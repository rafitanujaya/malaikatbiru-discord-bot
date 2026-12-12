import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';

import type { BotCommand } from '../../../core/types/command.types.js';

import { AppError } from '../../../shared/errors/app.error.js';

import type { ConfigurationActor } from '../../configurations/types/configuration.types.js';

import type { ServerStatsManagementService } from '../services/server-stats-management.service.js';

export const serverStatsCommandData = new SlashCommandBuilder()
  .setName('serverstats')
  .setDescription('Manage community server statistics')

  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)

  .addSubcommand((command) =>
    command.setName('setup').setDescription('Set up server statistics channels'),
  )

  .addSubcommand((command) =>
    command.setName('enable').setDescription('Enable automatic statistics updates'),
  )

  .addSubcommand((command) =>
    command.setName('disable').setDescription('Disable automatic statistics updates'),
  )

  .addSubcommand((command) =>
    command.setName('status').setDescription('View server statistics configuration'),
  );

export function createServerStatsCommand(management: ServerStatsManagementService): BotCommand {
  return {
    data: serverStatsCommandData,

    permissions: {
      member: PermissionFlagsBits.ManageGuild,
    },

    async execute(interaction) {
      if (!interaction.inCachedGuild()) {
        throw new AppError({
          code: 'GUILD_REQUIRED',
          category: 'VALIDATION',
          message: 'Server stats command requires a guild',
          userMessage: 'This command can only be used in the server.',
        });
      }

      const guild = interaction.guild;

      const subcommand = interaction.options.getSubcommand();

      const actor: ConfigurationActor = {
        actorId: interaction.user.id,
        source: 'discord',
      };

      // View configuration
      if (subcommand === 'status') {
        const config = management.getConfig(guild.id);

        const communityEnabled = management.isCommunityEnabled(guild.id);

        const configured = Boolean(
          config.categoryId && config.adventurersChannelId && config.botsChannelId,
        );

        const status = !config.enabled
          ? '⚪ Disabled'
          : communityEnabled
            ? '🟢 Enabled'
            : '⚪ Inactive (community disabled)';

        await interaction.reply({
          content: [
            '**Server Stats Status**',
            '',
            `Status: ${status}`,
            `Setup: ${configured ? 'Configured' : 'Incomplete'}`,
            'Refresh interval: 10 minutes',
            '',
            `Category: ${config.categoryId ? `<#${config.categoryId}>` : 'Not configured'}`,
            `Adventurers: ${
              config.adventurersChannelId ? `<#${config.adventurersChannelId}>` : 'Not configured'
            }`,
            `Bots: ${config.botsChannelId ? `<#${config.botsChannelId}>` : 'Not configured'}`,
          ].join('\n'),

          flags: MessageFlags.Ephemeral,

          allowedMentions: {
            parse: [],
          },
        });

        return;
      }

      // Acknowledge asynchronous management operations
      await interaction.deferReply({
        flags: MessageFlags.Ephemeral,
      });

      // Setup statistics channels
      if (subcommand === 'setup') {
        const config = await management.setup(guild, actor);

        await interaction.editReply({
          content: [
            '✅ Server stats setup completed.',
            '',
            `Adventurers: <#${config.adventurersChannelId}>`,
            `Bots: <#${config.botsChannelId}>`,
            '',
            config.enabled
              ? 'Automatic updates are enabled.'
              : 'Run `/serverstats enable` to start automatic updates.',
          ].join('\n'),

          allowedMentions: {
            parse: [],
          },
        });

        return;
      }

      // Enable or disable statistics
      if (subcommand === 'enable' || subcommand === 'disable') {
        const enabled = subcommand === 'enable';

        await management.setEnabled(guild, enabled, actor);

        const communityEnabled = management.isCommunityEnabled(guild.id);

        const content = enabled
          ? communityEnabled
            ? '🟢 Server stats enabled. Statistics will refresh on the next scheduled update.'
            : '🟡 Server stats enabled, but the community module is disabled.'
          : '⚪ Server stats disabled. Existing channels have been preserved.';

        await interaction.editReply({
          content,

          allowedMentions: {
            parse: [],
          },
        });

        return;
      }

      throw new AppError({
        code: 'INVALID_SUBCOMMAND',
        category: 'VALIDATION',
        message: 'Unknown server stats subcommand',
      });
    },
  };
}
