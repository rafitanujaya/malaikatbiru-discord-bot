import {
  MessageFlags,
  SlashCommandBuilder,
  type SlashCommandSubcommandBuilder,
} from 'discord.js';

import { env } from '../../../config/env.js';
import type { BotCommand } from '../../../core/types/command.types.js';
import { AppError } from '../../../shared/errors/app.error.js';
import { MODERATION_LIMITS } from '../constants/moderation.constants.js';
import { MODERATION_ACTION_LABELS } from '../constants/moderation-template.constants.js';
import { moderationSnowflakeSchema } from '../schemas/moderation-action.schema.js';
import type { ModerationActionService } from '../services/moderation-action.service.js';
import type { ModerationAuthorizationService } from '../services/moderation-authorization.service.js';
import type { ModerationCaseService } from '../services/moderation-case.service.js';
import { createModerationLogEmbed } from '../templates/moderation-log.template.js';
import { parseModerationDuration } from '../utils/moderation-duration.utils.js';

function addTargetOption(subcommand: SlashCommandSubcommandBuilder) {
  return subcommand.addUserOption((option) =>
    option
      .setName('user')
      .setDescription('Target member')
      .setRequired(true),
  );
}

function addReasonOption(subcommand: SlashCommandSubcommandBuilder) {
  return subcommand.addStringOption((option) =>
    option
      .setName('reason')
      .setDescription('Reason for this moderation action')
      .setMinLength(1)
      .setMaxLength(MODERATION_LIMITS.MAX_REASON_LENGTH)
      .setRequired(true),
  );
}

export const modCommandData = new SlashCommandBuilder()
  .setName('mod')
  .setDescription('Execute moderation actions and view moderation cases')
  .setDefaultMemberPermissions(0n)
  .addSubcommand((subcommand) =>
    addReasonOption(
      addTargetOption(
        subcommand
          .setName('warn')
          .setDescription('Issue a warning to a member'),
      ),
    ),
  )
  .addSubcommand((subcommand) =>
    addReasonOption(
      addTargetOption(
        subcommand
          .setName('timeout')
          .setDescription('Temporarily restrict a member'),
      ).addStringOption((option) =>
        option
          .setName('duration')
          .setDescription('Timeout duration, e.g. 10m, 2h, 7d')
          .setRequired(true),
      ),
    ),
  )
  .addSubcommand((subcommand) =>
    addReasonOption(
      addTargetOption(
        subcommand
          .setName('untimeout')
          .setDescription('Remove a member timeout'),
      ),
    ),
  )
  .addSubcommand((subcommand) =>
    addReasonOption(
      addTargetOption(
        subcommand
          .setName('kick')
          .setDescription('Remove a member from the server'),
      ),
    ),
  )
  .addSubcommand((subcommand) =>
    addReasonOption(
      addTargetOption(
        subcommand
          .setName('ban')
          .setDescription('Ban a member from the server'),
      ),
    ),
  )
  .addSubcommand((subcommand) =>
    addReasonOption(
      subcommand
        .setName('unban')
        .setDescription('Remove a user ban')
        .addStringOption((option) =>
          option
            .setName('user-id')
            .setDescription('Discord user ID')
            .setMinLength(17)
            .setMaxLength(20)
            .setRequired(true),
        ),
    ),
  )
  .addSubcommand((subcommand) =>
    addTargetOption(
      subcommand
        .setName('history')
        .setDescription('View a user moderation history'),
    )
      .addIntegerOption((option) =>
        option
          .setName('limit')
          .setDescription('Number of cases to display')
          .setMinValue(1)
          .setMaxValue(MODERATION_LIMITS.MAX_HISTORY_LIMIT),
      )
      .addIntegerOption((option) =>
        option
          .setName('before')
          .setDescription('Display cases before this case ID')
          .setMinValue(1),
      ),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('case')
      .setDescription('View moderation case details')
      .addIntegerOption((option) =>
        option
          .setName('id')
          .setDescription('Moderation case ID')
          .setMinValue(1)
          .setRequired(true),
      ),
  );

export function createModCommand(
  actions: ModerationActionService,
  authorization: ModerationAuthorizationService,
  cases: ModerationCaseService,
): BotCommand {
  return {
    data: modCommandData,

    async execute(interaction) {
      if (
        !interaction.inCachedGuild() ||
        interaction.guildId !== env.DISCORD_GUILD_ID
      ) {
        throw new AppError({
          code: 'MODERATION_COMMAND_INVALID_GUILD',
          category: 'PERMISSION',
          message: 'Moderation is unavailable in this guild',
        });
      }

      const guild = interaction.guild;
      const subcommand = interaction.options.getSubcommand();

      await interaction.deferReply({
        flags: MessageFlags.Ephemeral,
      });

      if (subcommand === 'history' || subcommand === 'case') {
        const actor = await guild.members.fetch({
          user: interaction.user.id,
          force: true,
        });

        authorization.authorizeHistory(actor);

        if (subcommand === 'case') {
          const caseId = interaction.options.getInteger('id', true);
          const moderationCase = cases.getCase(guild.id, caseId);

          await interaction.editReply({
            embeds: [createModerationLogEmbed(moderationCase)],
            allowedMentions: { parse: [] },
          });

          return;
        }

        const target = interaction.options.getUser('user', true);
        const limit =
          interaction.options.getInteger('limit') ??
          MODERATION_LIMITS.DEFAULT_HISTORY_LIMIT;

        const beforeCaseId =
          interaction.options.getInteger('before') ?? undefined;

        const history = cases.getHistory(
          guild.id,
          target.id,
          limit,
          beforeCaseId,
        );

        const summary = cases.getSummary(guild.id, target.id);

        const entries = history.map((item) => {
          const timestamp = Math.floor(item.createdAt.getTime() / 1000);

          return [
            `#${item.id}`,
            MODERATION_ACTION_LABELS[item.action],
            item.status,
            `<t:${timestamp}:d>`,
          ].join(' • ');
        });

        const cursor = history.at(-1)?.id;

        await interaction.editReply({
          content: [
            '**✦ Moderation History**',
            '',
            `Member: <@${target.id}>`,
            `Total cases: ${summary.totalCases}`,
            `Completed warnings: ${summary.completedWarnings}`,
            '',
            ...(entries.length > 0 ? entries : ['No cases found.']),
            '',
            ...(history.length === limit && cursor
              ? [`Next page: use \`before:${cursor}\`.`]
              : []),
          ].join('\n'),
          allowedMentions: { parse: [] },
        });

        return;
      }

      const actorId = interaction.user.id;

      if (subcommand === 'unban') {
        const targetId = interaction.options.getString('user-id', true);
        const reason = interaction.options.getString('reason', true);

        if (!moderationSnowflakeSchema.safeParse(targetId).success) {
          throw new AppError({
            code: 'MODERATION_INVALID_USER_ID',
            category: 'VALIDATION',
            message: 'Invalid Discord user ID',
            userMessage: 'Please provide a valid Discord user ID.',
          });
        }

        const moderationCase = await actions.executeManual(guild, {
          actorId,
          targetId,
          action: 'unban',
          reason,
        });

        await interaction.editReply({
          content: `✅ Unban completed. Case #${moderationCase.id}.`,
          allowedMentions: { parse: [] },
        });

        return;
      }

      if (
        subcommand !== 'warn' &&
        subcommand !== 'timeout' &&
        subcommand !== 'untimeout' &&
        subcommand !== 'kick' &&
        subcommand !== 'ban'
      ) {
        throw new AppError({
          code: 'MODERATION_UNKNOWN_SUBCOMMAND',
          category: 'VALIDATION',
          message: `Unknown moderation subcommand: ${subcommand}`,
        });
      }

      const target = interaction.options.getUser('user', true);
      const reason = interaction.options.getString('reason', true);

      const input = {
        actorId,
        targetId: target.id,
        reason,
      };

      const moderationCase =
        subcommand === 'timeout'
          ? await actions.executeManual(guild, {
              ...input,
              action: 'timeout',
              durationMs: parseModerationDuration(
                interaction.options.getString('duration', true),
              ),
            })
          : await actions.executeManual(guild, {
              ...input,
              action: subcommand,
            });

      await interaction.editReply({
        content: [
          `✅ ${MODERATION_ACTION_LABELS[moderationCase.action]} completed.`,
          `Member: <@${moderationCase.targetId}>`,
          `Case: #${moderationCase.id}`,
        ].join('\n'),
        allowedMentions: { parse: [] },
      });
    },
  };
}