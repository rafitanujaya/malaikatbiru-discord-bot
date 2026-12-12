import {
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from 'discord.js';

import { env } from '../../../config/env.js';
import type { BotCommand } from '../../../core/types/command.types.js';
import { AppError } from '../../../shared/errors/app.error.js';
import { KeyedLock } from '../../../shared/utils/keyed-lock.utils.js';
import { automaticModerationActionSchema } from '../schemas/moderation-action.schema.js';
import type {
  ModerationConfigUpdate,
  ModerationManagementService,
} from '../services/moderation-management.service.js';
import type { ModerationConfigurationActor } from '../types/moderation.types.js';
import { validateModerationLogChannel } from '../utils/moderation-channel.utils.js';

export const moderationCommandData = new SlashCommandBuilder()
  .setName('moderation')
  .setDescription('Configure moderation and security management')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addSubcommand((subcommand) =>
    subcommand
      .setName('setup')
      .setDescription('Configure moderation management')
      .addChannelOption((option) =>
        option
          .setName('log-channel')
          .setDescription('Private moderation log channel')
          .addChannelTypes(ChannelType.GuildText)
          .setRequired(true),
      )
      .addBooleanOption((option) =>
        option
          .setName('notify-member')
          .setDescription('Send moderation notifications to members'),
      )
      .addBooleanOption((option) =>
        option
          .setName('anti-spam')
          .setDescription('Enable or disable automatic spam detection'),
      )
      .addStringOption((option) =>
        option
          .setName('spam-action')
          .setDescription('Action when spam is detected')
          .addChoices(
            { name: 'Log only', value: 'log' },
            { name: 'Warning', value: 'warn' },
            { name: 'Timeout', value: 'timeout' },
          ),
      )
      .addBooleanOption((option) =>
        option
          .setName('anti-phishing')
          .setDescription('Enable or disable suspicious URL detection'),
      ),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('enable')
      .setDescription('Enable moderation management'),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('disable')
      .setDescription('Disable moderation management'),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('status')
      .setDescription('View moderation configuration and status'),
  );

export function createModerationCommand(
  management: ModerationManagementService,
): BotCommand {
  const configurationLock = new KeyedLock();

  return {
    data: moderationCommandData,

    permissions: {
      member: PermissionFlagsBits.ManageGuild,
    },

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
      const guildId = guild.id;
      const subcommand = interaction.options.getSubcommand();

      const actor: ModerationConfigurationActor = {
        actorId: interaction.user.id,
        source: 'discord',
      };

      await interaction.deferReply({
        flags: MessageFlags.Ephemeral,
      });

      const content = await configurationLock.run(guildId, async () => {
        const member = await guild.members.fetch({
          user: interaction.user.id,
          force: true,
        });

        if (
          member.user.bot ||
          !member.permissions.has(PermissionFlagsBits.ManageGuild)
        ) {
          throw new AppError({
            code: 'MODERATION_CONFIGURATION_PERMISSION_DENIED',
            category: 'PERMISSION',
            message: 'Member cannot configure moderation management',
          });
        }

        if (subcommand === 'setup') {
          const logChannel = interaction.options.getChannel(
            'log-channel',
            true,
            [ChannelType.GuildText],
          );

          const notifyMember =
            interaction.options.getBoolean('notify-member');

          const antiSpamEnabled =
            interaction.options.getBoolean('anti-spam');

          const rawSpamAction =
            interaction.options.getString('spam-action');

          const antiPhishingEnabled =
            interaction.options.getBoolean('anti-phishing');

          const spamAction =
            rawSpamAction === null
              ? undefined
              : automaticModerationActionSchema.parse(rawSpamAction);

          await validateModerationLogChannel(guild, logChannel.id);

          const update: ModerationConfigUpdate = {
            logging: {
              enabled: true,
              channelId: logChannel.id,
            },
            ...(notifyMember !== null
              ? { notifications: { notifyMember } }
              : {}),
            ...(antiSpamEnabled !== null || spamAction !== undefined
              ? {
                  antiSpam: {
                    ...(antiSpamEnabled !== null
                      ? { enabled: antiSpamEnabled }
                      : {}),
                    ...(spamAction !== undefined
                      ? { action: spamAction }
                      : {}),
                  },
                }
              : {}),
            ...(antiPhishingEnabled !== null
              ? {
                  antiPhishing: {
                    enabled: antiPhishingEnabled,
                    action: 'log',
                    deleteMaliciousMessages: false,
                  },
                }
              : {}),
          };

          const config = management.updateConfig(guildId, update, actor);
          const enabled = management.isModuleEnabled(guildId);

          return [
            '**✦ Moderation Management Configured**',
            '',
            `Log channel: <#${config.logging.channelId}>`,
            `Member notifications: ${config.notifications.notifyMember ? 'Enabled' : 'Disabled'}`,
            `Anti-spam: ${config.antiSpam.enabled ? 'Enabled' : 'Disabled'}`,
            `Spam action: ${config.antiSpam.action}`,
            `Anti-phishing: ${config.antiPhishing.enabled ? 'Enabled' : 'Disabled'}`,
            'Phishing detection: Local heuristics (log only)',
            '',
            enabled
              ? 'Moderation management is currently active.'
              : 'Use `/moderation enable` to activate moderation management.',
          ].join('\n');
        }

        if (subcommand === 'enable') {
          const config = management.getConfig(guildId);

          if (config.logging.enabled && config.logging.channelId) {
            await validateModerationLogChannel(guild, config.logging.channelId);
          }

          management.setModuleEnabled(guildId, true, actor);

          return '✅ Moderation management has been enabled.';
        }

        if (subcommand === 'disable') {
          management.setModuleEnabled(guildId, false, actor);

          return [
            'Moderation management has been disabled.',
            '',
            'New Aoi moderation actions are disabled.',
            'Existing punishments and moderation history are preserved.',
          ].join('\n');
        }

        if (subcommand === 'status') {
          const config = management.getConfig(guildId);
          const enabled = management.isModuleEnabled(guildId);
          const configured = management.isConfigured(guildId);

          const formatStatus = (value: boolean): string =>
            value ? 'Enabled' : 'Disabled';

          return [
            '**✦ Moderation Management Status**',
            '',
            '**Module**',
            `Status: ${formatStatus(enabled)}`,
            `Configured: ${configured ? 'Yes' : 'No'}`,
            '',
            '**Logging**',
            `Status: ${formatStatus(config.logging.enabled)}`,
            `Channel: ${config.logging.channelId ? `<#${config.logging.channelId}>` : 'Not configured'}`,
            `Log failed actions: ${formatStatus(config.logging.logFailedActions)}`,
            '',
            '**Notifications**',
            `Member DM: ${formatStatus(config.notifications.notifyMember)}`,
            '',
            '**Anti-spam**',
            `Status: ${formatStatus(config.antiSpam.enabled)}`,
            `Action: ${config.antiSpam.action}`,
            `Rate threshold: ${config.antiSpam.messageThreshold} messages/${config.antiSpam.windowSeconds}s`,
            `Duplicate threshold: ${config.antiSpam.duplicateMessageThreshold} messages/${config.antiSpam.duplicateWindowSeconds}s`,
            `Cooldown: ${config.antiSpam.cooldownSeconds}s`,
            `Delete spam messages: ${formatStatus(config.antiSpam.deleteSpamMessages)}`,
            '',
            '**Anti-phishing**',
            `Status: ${formatStatus(config.antiPhishing.enabled)}`,
            'Detection mode: Local heuristics',
            'Action: Log only',
            'Threat intelligence: Not integrated',
            `Trusted domains: ${config.antiPhishing.allowedDomains.length}`,
            '',
            '**Security Configuration**',
            `AutoMod integration: ${formatStatus(config.autoMod.enabled)}`,
            '',
            '**Exemptions**',
            `Exempt staff: ${config.exemptions.exemptStaff ? 'Yes' : 'No'}`,
            `Exempt roles: ${config.exemptions.roleIds.length}`,
            `Exempt channels: ${config.exemptions.channelIds.length}`,
          ].join('\n');
        }

        throw new AppError({
          code: 'MODERATION_UNKNOWN_SUBCOMMAND',
          category: 'VALIDATION',
          message: `Unknown moderation subcommand: ${subcommand}`,
        });
      });

      await interaction.editReply({
        content,
        allowedMentions: { parse: [] },
      });
    },
  };
}