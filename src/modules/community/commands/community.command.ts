import { ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';

import type { BotCommand } from '../../../core/types/command.types.js';

import type { ConfigurationService } from '../../configurations/services/configuration.service.js';

import type { ConfigurationActor } from '../../configurations/types/configuration.types.js';

import { communityConfigSchema } from '../schemas/community-config.schema.js';

import { AppError } from '../../../shared/errors/app.error.js';
import { validateCommunityChannel } from '../utils/channel-validation.utils.js';

export const communityCommandData = new SlashCommandBuilder()
  .setName('community')
  .setDescription('Manage community configuration')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)

  .addSubcommand((command) => command.setName('enable').setDescription('Enable community module'))

  .addSubcommand((command) => command.setName('disable').setDescription('Disable community module'))

  .addSubcommand((command) =>
    command
      .setName('welcome')
      .setDescription('Configure welcome messages')

      .addChannelOption((option) =>
        option
          .setName('channel')
          .setDescription('Welcome channel')
          .addChannelTypes(ChannelType.GuildText)
          .setRequired(true),
      )

      .addBooleanOption((option) =>
        option.setName('enabled').setDescription('Enable welcome messages').setRequired(true),
      ),
  )

  .addSubcommand((command) =>
    command
      .setName('goodbye')
      .setDescription('Configure goodbye messages')

      .addChannelOption((option) =>
        option
          .setName('channel')
          .setDescription('Goodbye channel')
          .addChannelTypes(ChannelType.GuildText)
          .setRequired(true),
      )

      .addBooleanOption((option) =>
        option.setName('enabled').setDescription('Enable goodbye messages').setRequired(true),
      ),
  )
  .addSubcommand((command) =>
    command.setName('status').setDescription('View community module status'),
  );

export function createCommunityCommand(configuration: ConfigurationService): BotCommand {
  return {
    data: communityCommandData,

    permissions: {
      member: PermissionFlagsBits.ManageGuild,
    },

    async execute(interaction) {
      if (!interaction.inGuild()) {
        throw new AppError({
          code: 'GUILD_REQUIRED',
          category: 'VALIDATION',
          message: 'Community command requires a guild',
        });
      }

      const guildId = interaction.guildId;
      const subcommand = interaction.options.getSubcommand();

      const actor: ConfigurationActor = {
        actorId: interaction.user.id,
        source: 'discord',
      };

      if (subcommand === 'status') {
        const moduleConfig = configuration.getModuleConfig(guildId, 'community');

        const config = communityConfigSchema.parse(moduleConfig.config);

        const moduleStatus = moduleConfig.enabled ? '🟢 Enabled' : '⚪ Disabled';

        const getFeatureStatus = (feature: typeof config.welcome): string => {
          if (!feature.enabled) {
            return '⚪ Disabled';
          }

          if (!feature.channelId) {
            return '🟡 Not configured';
          }

          if (!moduleConfig.enabled) {
            return '⚪ Inactive (module disabled)';
          }

          return `🟢 <#${feature.channelId}>`;
        };

        await interaction.reply({
          content: [
            '**Community Status**',
            '',
            `${moduleStatus.startsWith('🟢') ? '🟢' : '⚪'} Module: ${moduleConfig.enabled ? 'Enabled' : 'Disabled'}`,
            `Welcome: ${getFeatureStatus(config.welcome)}`,
            `Goodbye: ${getFeatureStatus(config.goodbye)}`,
          ].join('\n'),

          flags: MessageFlags.Ephemeral,

          allowedMentions: {
            parse: [],
          },
        });

        return;
      }

      if (subcommand === 'enable' || subcommand === 'disable') {
        const enabled = subcommand === 'enable';

        configuration.setModuleEnabled(guildId, 'community', enabled, actor);

        await interaction.reply({
          content: `Community module ${enabled ? 'enabled' : 'disabled'}.`,
          flags: MessageFlags.Ephemeral,
        });

        return;
      }

      if (subcommand !== 'welcome' && subcommand !== 'goodbye') {
        throw new AppError({
          code: 'INVALID_SUBCOMMAND',
          category: 'VALIDATION',
          message: 'Unknown community subcommand',
        });
      }

      const channel = interaction.options.getChannel('channel', true);

      const enabled = interaction.options.getBoolean('enabled', true);

      if (enabled) {
        if (!interaction.inCachedGuild()) {
          throw new AppError({
            code: 'GUILD_REQUIRED',
            category: 'VALIDATION',
            message: 'Community configuration requires a cached guild',
            userMessage: 'This command can only be used in the server.',
          });
        }

        await validateCommunityChannel(interaction.guild, channel.id, subcommand);
      }

      const current = communityConfigSchema.parse(
        configuration.getModuleConfig(guildId, 'community').config,
      );

      const next = communityConfigSchema.parse({
        ...current,

        [subcommand]: {
          ...current[subcommand],
          channelId: channel.id,
          enabled,
        },
      });

      configuration.updateModuleConfig(
        guildId,
        'community',
        {
          config: next,
        },
        actor,
      );

      await interaction.reply({
        content: `${subcommand} configuration updated.`,
        flags: MessageFlags.Ephemeral,
      });
    },
  };
}
