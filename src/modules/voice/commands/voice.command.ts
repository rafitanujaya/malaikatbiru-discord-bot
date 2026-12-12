
import {
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from 'discord.js';

import { env } from '../../../config/env.js';

import type { BotCommand } from '../../../core/types/command.types.js';

import { AppError } from '../../../shared/errors/app.error.js';

import type {
  VoiceManagementService,
  VoiceConfigurationActor,
} from '../services/voice-management.service.js';

import type { VoiceSetupService } from '../services/voice-setup.service.js';

import type { TemporaryVoiceChannelService } from '../services/temporary-voice-channel.service.js';

export const voiceCommandData = new SlashCommandBuilder()
  .setName('voice')
  .setDescription('Manage temporary voice channels')
  .setDefaultMemberPermissions(
    PermissionFlagsBits.ManageGuild,
  )

  // Configure voice management.
  .addSubcommand((subcommand) =>
    subcommand
      .setName('setup')
      .setDescription('Configure voice management')
      .addChannelOption((option) =>
        option
          .setName('trigger')
          .setDescription('Join to Create voice channel')
          .addChannelTypes(ChannelType.GuildVoice)
          .setRequired(true),
      )
      .addChannelOption((option) =>
        option
          .setName('category')
          .setDescription('Category for temporary voice rooms')
          .addChannelTypes(ChannelType.GuildCategory)
          .setRequired(true),
      )
      .addChannelOption((option) =>
        option
          .setName('control')
          .setDescription('Text channel for the control panel')
          .addChannelTypes(ChannelType.GuildText)
          .setRequired(true),
      ),
  )

  // Enable voice management.
  .addSubcommand((subcommand) =>
    subcommand
      .setName('enable')
      .setDescription('Enable voice management'),
  )

  // Disable voice management.
  .addSubcommand((subcommand) =>
    subcommand
      .setName('disable')
      .setDescription('Disable voice management'),
  )

  // Voice management status.
  .addSubcommand((subcommand) =>
    subcommand
      .setName('status')
      .setDescription('View voice management status'),
  );

export function createVoiceCommand(
  management: VoiceManagementService,
  setupService: VoiceSetupService,
  temporaryChannelService: TemporaryVoiceChannelService,
): BotCommand {
  return {
    data: voiceCommandData,

    permissions: {
      member: PermissionFlagsBits.ManageGuild,
    },

    async execute(interaction) {
      // Validate target guild.
      if (
        !interaction.inCachedGuild() ||
        interaction.guildId !== env.DISCORD_GUILD_ID
      ) {
        throw new AppError({
          code: 'VOICE_COMMAND_INVALID_GUILD',
          category: 'PERMISSION',
          message:
            'Voice management is unavailable in this guild',
        });
      }

      const guild = interaction.guild;
      const guildId = guild.id;

      const subcommand =
        interaction.options.getSubcommand();

      const actor: VoiceConfigurationActor = {
        actorId: interaction.user.id,
        source: 'discord',
      };

      await interaction.deferReply({
        flags: MessageFlags.Ephemeral,
      });

      // Configure voice management.
      if (subcommand === 'setup') {
        const trigger = interaction.options.getChannel(
          'trigger',
          true,
          [ChannelType.GuildVoice],
        );

        const category = interaction.options.getChannel(
          'category',
          true,
          [ChannelType.GuildCategory],
        );

        const control = interaction.options.getChannel(
          'control',
          true,
          [ChannelType.GuildText],
        );

        const config = await setupService.setup(
          guild,
          {
            triggerChannelId: trigger.id,
            categoryId: category.id,
            controlChannelId: control.id,
          },
          actor,
        );

        const moduleEnabled =
          management.isModuleEnabled(guildId);

        await interaction.editReply({
          content: [
            '**✦ Voice Management Configured**',
            '',
            `Trigger: <#${trigger.id}>`,
            `Category: <#${category.id}>`,
            `Control panel: <#${control.id}>`,
            '',
            `[Open control panel](https://discord.com/channels/${guildId}/${control.id}/${config.controlMessageId})`,
            '',
            moduleEnabled
              ? 'Voice management is currently active.'
              : 'Setup completed. Use `/voice enable` to activate voice management.',
          ].join('\n'),

          allowedMentions: {
            parse: [],
          },
        });

        return;
      }

      // Enable voice management.
      if (subcommand === 'enable') {
        await setupService.enable(
          guild,
          actor,
        );

        await interaction.editReply({
          content:
            '✅ Voice management has been enabled.',

          allowedMentions: {
            parse: [],
          },
        });

        return;
      }

      // Disable voice management.
      if (subcommand === 'disable') {
        await setupService.disable(
          guild,
          actor,
        );

        await interaction.editReply({
          content: [
            'Voice management has been disabled.',
            '',
            'New room creation and room controls are disabled.',
            'Existing rooms will still be cleaned up when empty.',
          ].join('\n'),

          allowedMentions: {
            parse: [],
          },
        });

        return;
      }

      // Display voice management status.
      if (subcommand === 'status') {
        const config = management.getConfig(guildId);

        const moduleEnabled =
          management.isModuleEnabled(guildId);

        const configured =
          management.isConfigured(guildId) &&
          Boolean(config.controlMessageId);

        const summary =
          temporaryChannelService.getSummary(guildId);

        const formatChannel = (
          channelId: string | null,
        ): string => {
          return channelId
            ? `<#${channelId}>`
            : 'Not configured';
        };

        await interaction.editReply({
          content: [
            '**✦ Voice Management Status**',
            '',
            '**Module**',
            `Status: ${moduleEnabled ? 'Enabled' : 'Disabled'}`,
            `Configured: ${configured ? 'Yes' : 'No'}`,
            '',
            '**Configuration**',
            `Trigger: ${formatChannel(config.triggerChannelId)}`,
            `Category: ${formatChannel(config.categoryId)}`,
            `Control channel: ${formatChannel(config.controlChannelId)}`,
            `Control panel ID: ${config.controlMessageId ?? 'Not configured'}`,
            '',
            '**Default Room Settings**',
            `Name: ${config.defaultChannelName}`,
            `Capacity: ${config.defaultUserLimit === 0 ? 'Unlimited' : config.defaultUserLimit}`,
            `Locked: ${config.defaultLocked ? 'Yes' : 'No'}`,
            `Cleanup delay: ${config.cleanupDelaySeconds}s`,
            `Automatic ownership transfer: ${config.transferOwnershipOnLeave ? 'Enabled' : 'Disabled'}`,
            '',
            '**Runtime State**',
            `Temporary rooms: ${summary.totalChannels}/${config.maxTemporaryChannels}`,
            `Locked rooms: ${summary.lockedChannels}`,
            `Empty rooms: ${summary.emptyChannels}`,
          ].join('\n'),

          allowedMentions: {
            parse: [],
          },
        });

        return;
      }

      throw new AppError({
        code: 'VOICE_UNKNOWN_SUBCOMMAND',
        category: 'VALIDATION',
        message: `Unknown voice subcommand: ${subcommand}`,
      });
    },
  };
}
