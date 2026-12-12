
import { env } from '../../../config/env.js';

import { logger } from '../../../infrastructure/logger/logger.js';

import type { AppDatabase } from '../../../infrastructure/database/database.js';

import type { ModerationCase } from '../../../infrastructure/database/schema/index.js';

import { AppError } from '../../../shared/errors/app.error.js';

import {
  MODERATION_LIMITS,
  MODERATION_MODULE_NAME,
} from '../constants/moderation.constants.js';

import { ModerationCaseRepository } from '../repositories/moderation-case.repository.js';

import { moderationCaseInputSchema } from '../schemas/moderation-case.schema.js';

import type { ModerationActionInput } from '../types/moderation.types.js';

export class ModerationCaseService {
  private readonly logger = logger.child({
    module: MODERATION_MODULE_NAME,
    feature: 'case-management',
  });

  private readonly repository: ModerationCaseRepository;

  constructor(
    private readonly db: AppDatabase,
  ) {
    this.repository = new ModerationCaseRepository(db);
  }

  createPending(
    input: ModerationActionInput,
  ): ModerationCase {
    const result =
      moderationCaseInputSchema.safeParse(input);

    if (!result.success) {
      throw new AppError({
        code: 'MODERATION_CASE_INVALID_INPUT',
        category: 'VALIDATION',
        message: 'Moderation case input is invalid',
        userMessage: 'Invalid moderation action.',
        cause: result.error,
      });
    }

    const data = result.data;

    this.validateGuild(data.guildId);

    const createCase = (
      repository: ModerationCaseRepository,
    ): ModerationCase => {
      return repository.create({
        guildId: data.guildId,
        targetId: data.targetId,
        moderatorId: data.moderatorId,
        action: data.action,
        source: data.source,
        reason: data.reason,
        status: 'pending',

        durationMs:
          data.action === 'timeout'
            ? data.durationMs
            : null,

        relatedCaseId:
          data.relatedCaseId ?? null,
      });
    };

    let moderationCase: ModerationCase;

    // Related case validation and creation must be consistent.
    if (data.relatedCaseId !== undefined) {
      const relatedCaseId = data.relatedCaseId;

      moderationCase = this.db.transaction((tx) => {
        const repository =
          new ModerationCaseRepository(tx);

        const relatedCase = repository.findById(
          data.guildId,
          relatedCaseId,
        );

        if (
          !relatedCase ||
          relatedCase.targetId !== data.targetId
        ) {
          throw new AppError({
            code: 'MODERATION_RELATED_CASE_INVALID',
            category: 'VALIDATION',
            message: 'Related moderation case is invalid',
          });
        }

        return createCase(repository);
      });
    } else {
      // A single insert does not require an explicit transaction.
      moderationCase = createCase(this.repository);
    }

    this.logger.info(
      {
        guildId: moderationCase.guildId,
        caseId: moderationCase.id,
        targetId: moderationCase.targetId,
        moderatorId: moderationCase.moderatorId,
        action: moderationCase.action,
        source: moderationCase.source,
      },
      'Pending moderation case created',
    );

    return moderationCase;
  }

  complete(
    guildId: string,
    caseId: number,
    expiresAt: Date | null = null,
  ): ModerationCase {
    const moderationCase = this.getCase(
      guildId,
      caseId,
    );

    if (
      moderationCase.action === 'timeout' &&
      (
        !expiresAt ||
        !Number.isFinite(expiresAt.getTime())
      )
    ) {
      throw new AppError({
        code: 'MODERATION_CASE_EXPIRATION_REQUIRED',
        category: 'VALIDATION',
        message:
          'Completed timeout requires a valid expiration date',
      });
    }

    if (
      moderationCase.action !== 'timeout' &&
      expiresAt !== null
    ) {
      throw new AppError({
        code: 'MODERATION_CASE_EXPIRATION_INVALID',
        category: 'VALIDATION',
        message:
          'Expiration is only supported for timeout actions',
      });
    }

    const updated = this.repository.transition(
      guildId,
      caseId,
      'pending',
      {
        status: 'completed',
        errorCode: null,
        completedAt: new Date(),
        expiresAt,
      },
    );

    const completedCase =
      this.requireTransition(updated, caseId);

    this.logger.info(
      {
        guildId,
        caseId,
        targetId: completedCase.targetId,
        action: completedCase.action,
      },
      'Moderation case completed',
    );

    return completedCase;
  }

  fail(
    guildId: string,
    caseId: number,
    errorCode: string,
  ): ModerationCase {
    this.validateGuild(guildId);

    const updated = this.repository.transition(
      guildId,
      caseId,
      'pending',
      {
        status: 'failed',
        errorCode,
        completedAt: null,
        expiresAt: null,
      },
    );

    const failedCase =
      this.requireTransition(updated, caseId);

    this.logger.warn(
      {
        guildId,
        caseId,
        targetId: failedCase.targetId,
        action: failedCase.action,
        errorCode,
      },
      'Moderation case failed',
    );

    return failedCase;
  }

  markUnknown(
    guildId: string,
    caseId: number,
    errorCode: string,
  ): ModerationCase {
    this.validateGuild(guildId);

    const updated = this.repository.transition(
      guildId,
      caseId,
      'pending',
      {
        status: 'unknown',
        errorCode,
        completedAt: null,
        expiresAt: null,
      },
    );

    const unknownCase =
      this.requireTransition(updated, caseId);

    this.logger.warn(
      {
        guildId,
        caseId,
        targetId: unknownCase.targetId,
        action: unknownCase.action,
        errorCode,
      },
      'Moderation case result is unknown',
    );

    return unknownCase;
  }

  getCase(
    guildId: string,
    caseId: number,
  ): ModerationCase {
    this.validateGuild(guildId);

    const moderationCase = this.repository.findById(
      guildId,
      caseId,
    );

    if (!moderationCase) {
      throw new AppError({
        code: 'MODERATION_CASE_NOT_FOUND',
        category: 'NOT_FOUND',
        message: `Moderation case ${caseId} was not found`,
        userMessage: `Moderation case #${caseId} does not exist.`,
      });
    }

    return moderationCase;
  }

  getHistory(
    guildId: string,
    targetId: string,
    limit: number = MODERATION_LIMITS.DEFAULT_HISTORY_LIMIT,
    beforeCaseId?: number,
  ): ModerationCase[] {
    this.validateGuild(guildId);

    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > MODERATION_LIMITS.MAX_HISTORY_LIMIT
    ) {
      throw new AppError({
        code: 'MODERATION_HISTORY_LIMIT_INVALID',
        category: 'VALIDATION',
        message: 'Moderation history limit is invalid',
      });
    }

    if (
      beforeCaseId !== undefined &&
      (
        !Number.isSafeInteger(beforeCaseId) ||
        beforeCaseId < 1
      )
    ) {
      throw new AppError({
        code: 'MODERATION_HISTORY_CURSOR_INVALID',
        category: 'VALIDATION',
        message: 'Moderation history cursor is invalid',
      });
    }

    return this.repository.findByTargetId(
      guildId,
      targetId,
      limit,
      beforeCaseId,
    );
  }

  getSummary(
    guildId: string,
    targetId: string,
  ): {
    totalCases: number;
    completedWarnings: number;
  } {
    this.validateGuild(guildId);

    return {
      totalCases: this.repository.countByTargetId(
        guildId,
        targetId,
      ),

      completedWarnings:
        this.repository.countCompletedWarnings(
          guildId,
          targetId,
        ),
    };
  }

  recoverPendingCases(
    guildId: string,
    startupAt: Date,
  ): number {
    this.validateGuild(guildId);

    const recoveredCount =
      this.repository.markStalePendingAsUnknown(
        guildId,
        startupAt,
      );

    if (recoveredCount > 0) {
      this.logger.warn(
        {
          guildId,
          recoveredCount,
        },
        'Unresolved moderation cases marked as unknown',
      );
    }

    return recoveredCount;
  }

  private requireTransition(
    moderationCase: ModerationCase | undefined,
    caseId: number,
  ): ModerationCase {
    if (!moderationCase) {
      throw new AppError({
        code: 'MODERATION_CASE_TRANSITION_CONFLICT',
        category: 'CONFLICT',
        message:
          `Moderation case ${caseId} is missing or no longer pending`,
      });
    }

    return moderationCase;
  }

  private validateGuild(guildId: string): void {
    if (guildId !== env.DISCORD_GUILD_ID) {
      throw new AppError({
        code: 'MODERATION_INVALID_GUILD',
        category: 'PERMISSION',
        message:
          'Moderation is unavailable in this guild',
      });
    }
  }
}
