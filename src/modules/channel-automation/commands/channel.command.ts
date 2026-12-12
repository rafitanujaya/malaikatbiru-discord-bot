import { ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';

import { env } from '../../../config/env.js';

import type { BotCommand } from '../../../core/types/command.types.js';

import { AppError } from '../../../shared/errors/app.error.js';

import {
  channelRuleSchema,
  type ContentMode,
} from '../schemas/channel-automation-config.schema.js';

import type {
  ChannelManagementService,
  ChannelConfigurationActor,
  ChannelRuleUpdate,
} from '../services/channel-management.service.js';

import type { StickyMessageService } from '../services/sticky-message.service.js';

export const channelCommandData = new SlashCommandBuilder()
  .setName('channel')
  .setDescription('Manage channel automation')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)

  // Enable module.
  .addSubcommand((subcommand) =>
    subcommand.setName('enable').setDescription('Enable channel automation'),
  )

  // Disable module.
  .addSubcommand((subcommand) =>
    subcommand.setName('disable').setDescription('Disable channel automation'),
  )

  // Quick channel configuration.
  .addSubcommand((subcommand) =>
    subcommand
      .setName('setup')
      .setDescription('Configure channel automation')
      .addChannelOption((option) =>
        option
          .setName('target')
          .setDescription('Target text channel')
          .addChannelTypes(ChannelType.GuildText)
          .setRequired(true),
      )
      .addBooleanOption((option) =>
        option.setName('enabled').setDescription('Enable or disable this channel'),
      )
      .addStringOption((option) =>
        option
          .setName('content')
          .setDescription('Required message content')
          .addChoices(
            { name: 'Any', value: 'any' },
            { name: 'Image', value: 'image' },
            { name: 'Video', value: 'video' },
            { name: 'Image or Video', value: 'media' },
            { name: 'Any Attachment', value: 'attachment' },
          ),
      )
      .addBooleanOption((option) =>
        option.setName('thread').setDescription('Enable automatic threads'),
      )
      .addStringOption((option) =>
        option
          .setName('reactions')
          .setDescription('Up to 3 emojis separated by spaces, or off')
          .setMaxLength(200),
      )
      .addStringOption((option) =>
        option
          .setName('sticky')
          .setDescription('Sticky message content, or off')
          .setMaxLength(2000),
      ),
  )

  // Remove channel configuration.
  .addSubcommand((subcommand) =>
    subcommand
      .setName('remove')
      .setDescription('Remove channel automation configuration')
      .addChannelOption((option) =>
        option
          .setName('target')
          .setDescription('Target text channel')
          .addChannelTypes(ChannelType.GuildText)
          .setRequired(true),
      ),
  )

  // Display configuration status.
  .addSubcommand((subcommand) =>
    subcommand
      .setName('status')
      .setDescription('View channel automation status')
      .addChannelOption((option) =>
        option
          .setName('target')
          .setDescription('Target text channel')
          .addChannelTypes(ChannelType.GuildText),
      ),
  );

export function createChannelCommand(
  management: ChannelManagementService,
  stickyMessageService: StickyMessageService,
): BotCommand {
  return {
    data: channelCommandData,

    permissions: {
      member: PermissionFlagsBits.ManageGuild,
    },

    async execute(interaction) {
      // Validate target guild.
      if (!interaction.inCachedGuild() || interaction.guildId !== env.DISCORD_GUILD_ID) {
        throw new AppError({
          code: 'CHANNEL_COMMAND_INVALID_GUILD',
          category: 'PERMISSION',
          message: 'Channel command is unavailable in this guild',
        });
      }

      const guildId = interaction.guildId;

      const subcommand = interaction.options.getSubcommand();

      const actor: ChannelConfigurationActor = {
        actorId: interaction.user.id,
        source: 'discord',
      };

      // All management responses are private.
      await interaction.deferReply({
        flags: MessageFlags.Ephemeral,
      });

      // Module activation.
      if (subcommand === 'enable') {
        management.setModuleEnabled(guildId, true, actor);

        await interaction.editReply({
          content: 'Channel automation has been enabled.',
          allowedMentions: { parse: [] },
        });

        return;
      }

      // Module deactivation.
      if (subcommand === 'disable') {
        management.setModuleEnabled(guildId, false, actor);

        await interaction.editReply({
          content: 'Channel automation has been disabled. Existing configurations are preserved.',
          allowedMentions: { parse: [] },
        });

        return;
      }

      // Retrieve target channel.
      const target = interaction.options.getChannel('target', false, [ChannelType.GuildText]);

      // Module or channel status.
      if (subcommand === 'status') {
        const moduleEnabled = management.isModuleEnabled(guildId);

        const config = management.getConfig(guildId);

        if (!target) {
          const rules = Object.values(config.channels);

          const enabledCount = rules.filter((rule) => rule.enabled).length;

          await interaction.editReply({
            content: [
              '**Channel Automation Status**',
              '',
              `Module: ${moduleEnabled ? 'Enabled' : 'Disabled'}`,
              `Configured channels: ${rules.length}`,
              `Enabled channels: ${enabledCount}`,
              `Active channels: ${moduleEnabled ? enabledCount : 0}`,
            ].join('\n'),
            allowedMentions: { parse: [] },
          });

          return;
        }

        const rule = management.getChannelRule(guildId, target.id);

        if (!rule) {
          await interaction.editReply({
            content: `<#${target.id}> has no automation configuration.`,
            allowedMentions: { parse: [] },
          });

          return;
        }

        await interaction.editReply({
          content: [
            '**Channel Automation Status**',
            '',
            `Channel: <#${target.id}>`,
            `Module: ${moduleEnabled ? 'Enabled' : 'Disabled'}`,
            `Channel: ${rule.enabled ? 'Enabled' : 'Disabled'}`,
            `Runtime: ${moduleEnabled && rule.enabled ? 'Active' : 'Inactive'}`,
            '',
            `Content mode: ${rule.contentValidation.mode}`,
            `Allow caption: ${rule.contentValidation.allowCaption ? 'Yes' : 'No'}`,
            `Auto thread: ${rule.autoThread.enabled ? 'Enabled' : 'Disabled'}`,
            `Auto reaction: ${rule.autoReaction.enabled ? rule.autoReaction.emojis.join(' ') : 'Disabled'}`,
            `Sticky message: ${rule.stickyMessage.enabled ? 'Enabled' : 'Disabled'}`,
          ].join('\n'),
          allowedMentions: { parse: [] },
        });

        return;
      }

      // Validate required target channel.
      if (!target) {
        throw new AppError({
          code: 'CHANNEL_COMMAND_TARGET_REQUIRED',
          category: 'VALIDATION',
          message: 'A target text channel is required',
          userMessage: 'Please select a target text channel.',
        });
      }

      // Remove channel configuration.
      if (subcommand === 'remove') {
        const rule = management.getChannelRule(guildId, target.id);

        if (rule?.enabled) {
          management.updateChannelRule(guildId, target.id, { enabled: false }, actor);
        }

        // Clean up Discord message and runtime state.
        await stickyMessageService.remove(target);

        // Remove configuration after successful cleanup.
        management.removeChannelRule(guildId, target.id, actor);

        await interaction.editReply({
          content: `Automation configuration for <#${target.id}> has been removed.`,
          allowedMentions: { parse: [] },
        });

        return;
      }

      // Configure target channel.
      if (subcommand === 'setup') {
        const currentRule = management.getChannelRule(guildId, target.id);

        const enabled = interaction.options.getBoolean('enabled');

        const content = interaction.options.getString('content');

        const thread = interaction.options.getBoolean('thread');

        const reactions = interaction.options.getString('reactions');

        const sticky = interaction.options.getString('sticky');

        const update: ChannelRuleUpdate = {
          enabled: enabled ?? currentRule?.enabled ?? true,

          ...(content !== null
            ? {
                contentValidation: {
                  mode: content as ContentMode,
                },
              }
            : {}),

          ...(thread !== null
            ? {
                autoThread: {
                  enabled: thread,
                },
              }
            : {}),

          ...(reactions !== null
            ? {
                autoReaction:
                  reactions.trim().toLowerCase() === 'off'
                    ? {
                        enabled: false,
                        emojis: [],
                      }
                    : {
                        enabled: true,
                        emojis: reactions.trim().split(/\s+/u),
                      },
              }
            : {}),

          ...(sticky !== null
            ? {
                stickyMessage:
                  sticky.trim().toLowerCase() === 'off'
                    ? {
                        enabled: false,
                        message: null,
                      }
                    : {
                        enabled: true,
                        message: sticky,
                      },
              }
            : {}),
        };

        // Preview merged configuration before persistence.
        const base = currentRule ?? channelRuleSchema.parse({});

        const result = channelRuleSchema.safeParse({
          ...base,
          ...update,

          contentValidation: {
            ...base.contentValidation,
            ...update.contentValidation,
          },

          autoThread: {
            ...base.autoThread,
            ...update.autoThread,
          },

          autoReaction: {
            ...base.autoReaction,
            ...update.autoReaction,
          },

          stickyMessage: {
            ...base.stickyMessage,
            ...update.stickyMessage,
          },

          invalidMessage: {
            ...base.invalidMessage,
            ...update.invalidMessage,
          },
        });

        if (!result.success) {
          throw new AppError({
            code: 'CHANNEL_SETUP_INVALID_CONFIG',
            category: 'VALIDATION',
            message: 'Channel setup configuration is invalid',
            userMessage: 'Invalid configuration. Please check your options.',
            cause: result.error,
          });
        }

        const nextRule = result.data;

        // Validate effective bot permissions.
        if (nextRule.enabled) {
          const botUser = interaction.client.user;

          const permissions = target.permissionsFor(botUser);

          const requiredPermissions = [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.ReadMessageHistory,
          ];

          if (nextRule.contentValidation.mode !== 'any') {
            requiredPermissions.push(PermissionFlagsBits.ManageMessages);

            if (nextRule.invalidMessage.notify) {
              requiredPermissions.push(
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.EmbedLinks,
              );
            }
          }

          if (nextRule.autoThread.enabled) {
            requiredPermissions.push(PermissionFlagsBits.CreatePublicThreads);
          }

          if (nextRule.autoReaction.enabled) {
            requiredPermissions.push(PermissionFlagsBits.AddReactions);
          }

          if (nextRule.stickyMessage.enabled) {
            requiredPermissions.push(
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.EmbedLinks,
            );
          }

          if (!permissions?.has(requiredPermissions)) {
            throw new AppError({
              code: 'CHANNEL_SETUP_PERMISSION_DENIED',
              category: 'PERMISSION',
              message: `Missing automation permissions in channel ${target.id}`,
              userMessage: 'Aoi does not have the required permissions in this channel.',
            });
          }
        }

        // Persist through the domain configuration service.
        const savedRule = management.updateChannelRule(guildId, target.id, update, actor);

        const moduleEnabled = management.isModuleEnabled(guildId);

        // Clean up disabled sticky messages.
        if (!savedRule.enabled || !savedRule.stickyMessage.enabled) {
          await stickyMessageService.remove(target);
        } else if (
          moduleEnabled &&
          (!currentRule?.enabled ||
            !currentRule.stickyMessage.enabled ||
            currentRule.stickyMessage.message !== savedRule.stickyMessage.message)
        ) {
          // Publish new or updated sticky content.
          await stickyMessageService.refresh(target);
        }

        await interaction.editReply({
          content: [
            '**Channel Automation Configured**',
            '',
            `Channel: <#${target.id}>`,
            `Enabled: ${savedRule.enabled ? 'Yes' : 'No'}`,
            `Content: ${savedRule.contentValidation.mode}`,
            `Auto thread: ${savedRule.autoThread.enabled ? 'Enabled' : 'Disabled'}`,
            `Auto reaction: ${savedRule.autoReaction.enabled ? savedRule.autoReaction.emojis.join(' ') : 'Disabled'}`,
            `Sticky message: ${savedRule.stickyMessage.enabled ? 'Enabled' : 'Disabled'}`,
            '',
            moduleEnabled
              ? 'Configuration saved successfully.'
              : 'Configuration saved. Use `/channel enable` to activate the module.',
          ].join('\n'),
          allowedMentions: { parse: [] },
        });

        return;
      }

      throw new AppError({
        code: 'CHANNEL_COMMAND_UNKNOWN_SUBCOMMAND',
        category: 'VALIDATION',
        message: `Unknown channel subcommand: ${subcommand}`,
      });
    },
  };
}
