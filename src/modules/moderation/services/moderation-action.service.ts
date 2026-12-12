import { DiscordAPIError, RESTJSONErrorCodes, type Guild, type GuildMember } from 'discord.js';

import { env } from '../../../config/env.js';

import { logger } from '../../../infrastructure/logger/logger.js';

import type { ModerationCase } from '../../../infrastructure/database/schema/index.js';

import { AppError } from '../../../shared/errors/app.error.js';

import { serializeError } from '../../../shared/utils/error.utils.js';

import type { KeyedLock } from '../../../shared/utils/keyed-lock.utils.js';

import { MODERATION_MODULE_NAME } from '../constants/moderation.constants.js';

import { moderationCaseInputSchema } from '../schemas/moderation-case.schema.js';

import type {
  AutomaticModerationInput,
  ManualModerationInput,
  ModerationActionInput,
} from '../types/moderation.types.js';

import { createModerationAuditReason } from '../utils/moderation-audit-reason.utils.js';

import type { ModerationAuthorizationService } from './moderation-authorization.service.js';

import type { ModerationCaseService } from './moderation-case.service.js';
import type { ModerationFeedbackService } from './moderation-feedback.service.js';


export type AutomaticModerationResult = {
  readonly action: 'log' | 'warn' | 'timeout';
  readonly moderationCase: ModerationCase | null;
  readonly deleteMessage: boolean;
};

export class ModerationActionService {
  private readonly logger = logger.child({
    module: MODERATION_MODULE_NAME,
    feature: 'action',
  });

  constructor(
    private readonly authorization: ModerationAuthorizationService,

    private readonly cases: ModerationCaseService,

    private readonly lock: KeyedLock,
    private readonly feedback: ModerationFeedbackService,
  ) {}

  async executeManual(guild: Guild, input: ManualModerationInput): Promise<ModerationCase> {
    this.validateGuild(guild);

    const actionInput = this.validateInput(guild.id, input);
    const lockKey = `${guild.id}:${actionInput.targetId}`;

    let finalizedCase: ModerationCase | undefined;

    try {
      return await this.lock.run(lockKey, async () => {
        await this.refreshAuthorizationState(guild);

        const actor = await this.fetchMember(guild, input.actorId);

        const execute = async (
          callback: (auditReason: string) => Promise<Date | null>,
        ): Promise<ModerationCase> => {
          return this.executeWithCase(actionInput, callback, (result) => {
            finalizedCase = result;
          });
        };

        if (actionInput.action === 'unban') {
          this.authorization.authorizeUnban(actor, actionInput.targetId);

          await this.validateActiveBan(guild, actionInput.targetId);

          const currentActor = await this.fetchMember(guild, input.actorId);

          this.authorization.authorizeUnban(currentActor, actionInput.targetId);

          return execute(async (auditReason) => {
            await guild.bans.remove(actionInput.targetId, auditReason);

            return null;
          });
        }

        const target = await this.fetchMember(guild, actionInput.targetId);

        this.authorization.authorizeManual(actor, target, actionInput.action);
        this.validateActionState(target, actionInput);

        return execute((auditReason) => this.executeMemberAction(target, actionInput, auditReason));
      });
    } finally {
      if (finalizedCase) {
        await this.feedback.publish(guild, finalizedCase);
      }
    }
  }

  async executeAutomatic(
  guild: Guild,
  input: AutomaticModerationInput,
): Promise<AutomaticModerationResult | undefined> {
  this.validateGuild(guild);

  const lockKey = `${guild.id}:${input.targetId}`;
  let finalizedCase: ModerationCase | undefined;

  try {
    return await this.lock.run(lockKey, async () => {
      await this.refreshAuthorizationState(guild);

      const target = await this.fetchMember(guild, input.targetId);

      const eligibility = this.authorization.authorizeAutomatic(
        target,
        input.channelId,
        'log',
        input.parentChannelId,
      );

      if (!eligibility.allowed) {
        return undefined;
      }

      const policy = eligibility.config[input.feature];

      if (!policy.enabled) {
        return undefined;
      }

      const action = policy.action;

      const authorization = this.authorization.authorizeAutomatic(
        target,
        input.channelId,
        action,
        input.parentChannelId,
      );

      if (!authorization.allowed) {
        return undefined;
      }

      const deleteMessage =
        input.feature === 'antiSpam'
          ? authorization.config.antiSpam.deleteSpamMessages
          : authorization.config.antiPhishing.deleteMaliciousMessages;

      if (action === 'log') {
        return {
          action,
          moderationCase: null,
          deleteMessage,
        };
      }

      const context = {
        guildId: guild.id,
        targetId: target.id,
        moderatorId: null,
        source: 'automatic' as const,
        reason: input.reason,
      };

      const actionInput: ModerationActionInput =
        action === 'timeout'
          ? {
              ...context,
              action,
              durationMs: policy.timeoutDurationMs,
            }
          : {
              ...context,
              action,
            };

      this.validateActionState(target, actionInput);

      const moderationCase = await this.executeWithCase(
        actionInput,
        (auditReason) =>
          this.executeMemberAction(target, actionInput, auditReason),
        (result) => {
          finalizedCase = result;
        },
      );

      return {
        action,
        moderationCase,
        deleteMessage,
      };
    });
  } finally {
    if (finalizedCase) {
      await this.feedback.publish(guild, finalizedCase);
    }
  }
}

private async executeWithCase(
  input: ModerationActionInput,
  execute: (auditReason: string) => Promise<Date | null>,
  onFinalized: (moderationCase: ModerationCase) => void,
): Promise<ModerationCase> {
  const pendingCase = this.cases.createPending(input);
  const auditReason = createModerationAuditReason(pendingCase);

  let expiresAt: Date | null;

  try {
    expiresAt = await execute(auditReason);
  } catch (error: unknown) {
    const failure = this.classifyFailure(error);
    const failedCase = this.recordExecutionFailure(pendingCase, failure);

    if (failedCase) {
      onFinalized(failedCase);
    }

    this.logger.error(
      {
        guildId: pendingCase.guildId,
        caseId: pendingCase.id,
        targetId: pendingCase.targetId,
        action: pendingCase.action,
        result: failure.status,
        error: serializeError(error),
      },
      'Moderation action execution failed',
    );

    throw new AppError({
      code: failure.code,
      category: 'EXTERNAL_SERVICE',
      message: `Moderation action failed for case ${pendingCase.id}`,
      userMessage:
        failure.status === 'unknown'
          ? `The result of case #${pendingCase.id} could not be confirmed. Check the case before retrying.`
          : `Moderation action failed. Case #${pendingCase.id}.`,
      cause: error,
    });
  }

  try {
    const completedCase = this.cases.complete(
      pendingCase.guildId,
      pendingCase.id,
      expiresAt,
    );

    onFinalized(completedCase);

    return completedCase;
  } catch (error: unknown) {
    this.logger.error(
      {
        guildId: pendingCase.guildId,
        caseId: pendingCase.id,
        targetId: pendingCase.targetId,
        action: pendingCase.action,
        error: serializeError(error),
      },
      'Moderation action executed but case completion failed',
    );

    const unresolvedCase = this.recordExecutionFailure(pendingCase, {
      status: 'unknown',
      code: 'MODERATION_CASE_COMPLETION_FAILED',
    });

    if (unresolvedCase) {
      onFinalized(unresolvedCase);
    }

    throw new AppError({
      code: 'MODERATION_CASE_COMPLETION_FAILED',
      category: 'INTERNAL',
      message: `Failed to finalize moderation case ${pendingCase.id}`,
      userMessage:
        `Case #${pendingCase.id} could not be finalized. Verify the action before retrying.`,
      cause: error,
    });
  }
}

  private async executeMemberAction(
    target: GuildMember,
    input: ModerationActionInput,
    auditReason: string,
  ): Promise<Date | null> {
    switch (input.action) {
      case 'warn': {
        // Internal warning recorded through case persistence.
        return null;
      }

      case 'timeout': {
        const updatedMember = await target.timeout(input.durationMs, auditReason);

        const expiresAt = updatedMember.communicationDisabledUntil;

        if (!expiresAt) {
          throw new AppError({
            code: 'MODERATION_TIMEOUT_RESULT_UNCONFIRMED',

            category: 'EXTERNAL_SERVICE',

            message: 'Discord did not return the timeout expiration',
          });
        }

        return expiresAt;
      }

      case 'untimeout': {
        await target.timeout(null, auditReason);

        return null;
      }

      case 'kick': {
        await target.kick(auditReason);

        return null;
      }

      case 'ban': {
        await target.ban({
          reason: auditReason,

          deleteMessageSeconds: 0,
        });

        return null;
      }

      case 'unban': {
        throw new AppError({
          code: 'MODERATION_INVALID_MEMBER_ACTION',

          category: 'INTERNAL',

          message: 'Unban must be executed through the guild ban manager',
        });
      }
    }
  }

  private validateActionState(target: GuildMember, input: ModerationActionInput): void {
    // Do not record successful reversals for inactive punishments.
    if (input.action === 'untimeout' && !target.isCommunicationDisabled()) {
      throw new AppError({
        code: 'MODERATION_TIMEOUT_NOT_ACTIVE',

        category: 'CONFLICT',

        message: 'Target does not have an active timeout',

        userMessage: 'This member is not currently timed out.',
      });
    }

    // Prevent accidentally shortening an existing timeout.
    if (input.action === 'timeout' && target.isCommunicationDisabled()) {
      const requestedExpiration = Date.now() + input.durationMs;

      if (target.communicationDisabledUntilTimestamp >= requestedExpiration) {
        throw new AppError({
          code: 'MODERATION_TIMEOUT_ALREADY_ACTIVE',

          category: 'CONFLICT',

          message: 'Target already has an equal or longer timeout',

          userMessage: 'This member already has an equal or longer active timeout.',
        });
      }
    }
  }

  private async refreshAuthorizationState(guild: Guild): Promise<void> {
    try {
      await guild.roles.fetch();

      await guild.members.fetchMe({
        force: true,
      });
    } catch (error: unknown) {
      throw new AppError({
        code: 'MODERATION_AUTHORIZATION_REFRESH_FAILED',

        category: 'EXTERNAL_SERVICE',

        message: 'Failed to refresh moderation authorization state',

        cause: error,
      });
    }
  }

  private async fetchMember(guild: Guild, memberId: string): Promise<GuildMember> {
    try {
      return await guild.members.fetch({
        user: memberId,
        force: true,
      });
    } catch (error: unknown) {
      if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownMember) {
        throw new AppError({
          code: 'MODERATION_MEMBER_NOT_FOUND',

          category: 'NOT_FOUND',

          message: `Guild member ${memberId} was not found`,

          userMessage: 'The selected member is no longer in this server.',

          cause: error,
        });
      }

      throw new AppError({
        code: 'MODERATION_MEMBER_FETCH_FAILED',

        category: 'EXTERNAL_SERVICE',

        message: `Failed to retrieve guild member ${memberId}`,

        cause: error,
      });
    }
  }

  private async validateActiveBan(guild: Guild, targetId: string): Promise<void> {
    try {
      await guild.bans.fetch({
        user: targetId,
        force: true,
      });
    } catch (error: unknown) {
      if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownBan) {
        throw new AppError({
          code: 'MODERATION_BAN_NOT_FOUND',

          category: 'NOT_FOUND',

          message: `Active ban for user ${targetId} was not found`,

          userMessage: 'This user is not currently banned.',

          cause: error,
        });
      }

      throw new AppError({
        code: 'MODERATION_BAN_FETCH_FAILED',

        category: 'EXTERNAL_SERVICE',

        message: 'Failed to retrieve active guild ban',

        cause: error,
      });
    }
  }

  private validateInput(guildId: string, input: ManualModerationInput): ModerationActionInput {
    const result = moderationCaseInputSchema.safeParse({
      guildId,

      targetId: input.targetId,

      moderatorId: input.actorId,

      source: 'manual',

      action: input.action,

      reason: input.reason,

      ...(input.relatedCaseId !== undefined
        ? {
            relatedCaseId: input.relatedCaseId,
          }
        : {}),

      ...(input.action === 'timeout'
        ? {
            durationMs: input.durationMs,
          }
        : {}),
    });

    if (!result.success) {
      throw new AppError({
        code: 'MODERATION_ACTION_INVALID_INPUT',

        category: 'VALIDATION',

        message: 'Manual moderation action input is invalid',

        userMessage: 'Invalid moderation action input.',

        cause: result.error,
      });
    }

    return result.data;
  }

  private classifyFailure(error: unknown): {
    status: 'failed' | 'unknown';
    code: string;
  } {
    // Explicit client-side Discord rejection.
    if (
      error instanceof DiscordAPIError &&
      error.status >= 400 &&
      error.status < 500 &&
      error.status !== 408
    ) {
      return {
        status: 'failed',
        code: `DISCORD_${error.code}`,
      };
    }

    // Network errors and server errors may have
    // occurred after Discord applied the action.
    return {
      status: 'unknown',
      code: 'MODERATION_RESULT_UNCONFIRMED',
    };
  }

private recordExecutionFailure(
  moderationCase: ModerationCase,
  failure: {
    status: 'failed' | 'unknown';
    code: string;
  },
): ModerationCase | undefined {
  try {
    if (failure.status === 'failed') {
      return this.cases.fail(
        moderationCase.guildId,
        moderationCase.id,
        failure.code,
      );
    }

    return this.cases.markUnknown(
      moderationCase.guildId,
      moderationCase.id,
      failure.code,
    );
  } catch (error: unknown) {
    this.logger.error(
      {
        guildId: moderationCase.guildId,
        caseId: moderationCase.id,
        expectedStatus: failure.status,
        error: serializeError(error),
      },
      'Failed to persist moderation execution result',
    );

    return undefined;
  }
}

  private validateGuild(guild: Guild): void {
    if (guild.id !== env.DISCORD_GUILD_ID) {
      throw new AppError({
        code: 'MODERATION_INVALID_GUILD',

        category: 'PERMISSION',

        message: 'Moderation is unavailable in this guild',
      });
    }
  }
}
