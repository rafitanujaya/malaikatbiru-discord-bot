import { MessageFlags, type ButtonInteraction } from 'discord.js';

import type { BotComponent } from '../../../core/types/component.types.js';

import { AppError } from '../../../shared/errors/app.error.js';

import { VOICE_COMPONENT_IDS } from '../constants/voice-component.constants.js';

import type { VoiceManagementService } from '../services/voice-management.service.js';

import type { VoiceControlService } from '../services/voice-control.service.js';

import type { VoiceOwnershipService } from '../services/voice-ownership.service.js';

import type { VoiceInteractionSessionService } from '../services/voice-interaction-session.service.js';

import {
  createVoiceRenameModal,
  createVoiceLimitModal,
} from '../templates/voice-control-modal.template.js';

import { createVoiceTransferPrompt } from '../templates/voice-transfer.template.js';

import { requireVoiceInteractionMember } from '../utils/voice-interaction.utils.js';

export function createVoiceButtonComponents(
  management: VoiceManagementService,
  control: VoiceControlService,
  ownership: VoiceOwnershipService,
  sessions: VoiceInteractionSessionService,
): BotComponent<'button'>[] {
  function validateControlPanel(interaction: ButtonInteraction): void {
    const member = requireVoiceInteractionMember(interaction);

    const config = management.getActiveConfig(member.guild.id);

    if (!config) {
      throw new AppError({
        code: 'VOICE_MODULE_DISABLED',
        category: 'CONFLICT',
        message: 'Voice management module is disabled',
        userMessage: 'Voice management is currently disabled.',
      });
    }

    if (
      interaction.channelId !== config.controlChannelId ||
      interaction.message.id !== config.controlMessageId
    ) {
      throw new AppError({
        code: 'VOICE_CONTROL_PANEL_INVALID',
        category: 'VALIDATION',
        message: 'Voice control panel is invalid or outdated',
        userMessage: 'Please use the current voice control panel.',
      });
    }
  }

  return [
    // Rename room.
    {
      customId: VOICE_COMPONENT_IDS.button.rename,
      type: 'button',

      async execute(interaction) {
        validateControlPanel(interaction);

        const member = requireVoiceInteractionMember(interaction);

        const channel = ownership.getOwnedChannel(member);

        sessions.create(member.guild.id, member.id, channel.id, 'rename');

        try {
          await interaction.showModal(createVoiceRenameModal(channel.name));
        } catch (error: unknown) {
          sessions.discard(member.guild.id, member.id, 'rename');

          throw error;
        }
      },
    },

    // Set room capacity.
    {
      customId: VOICE_COMPONENT_IDS.button.limit,
      type: 'button',

      async execute(interaction) {
        validateControlPanel(interaction);

        const member = requireVoiceInteractionMember(interaction);

        const channel = ownership.getOwnedChannel(member);

        sessions.create(member.guild.id, member.id, channel.id, 'limit');

        try {
          await interaction.showModal(createVoiceLimitModal(channel.userLimit));
        } catch (error: unknown) {
          sessions.discard(member.guild.id, member.id, 'limit');

          throw error;
        }
      },
    },

    // Lock room.
    {
      customId: VOICE_COMPONENT_IDS.button.lock,
      type: 'button',

      async execute(interaction) {
        validateControlPanel(interaction);

        const member = requireVoiceInteractionMember(interaction);

        await interaction.deferReply({
          flags: MessageFlags.Ephemeral,
        });

        await control.lockRoom(member);

        await interaction.editReply({
          content: '🔒 Your room has been locked.',
          allowedMentions: { parse: [] },
        });
      },
    },

    // Unlock room.
    {
      customId: VOICE_COMPONENT_IDS.button.unlock,
      type: 'button',

      async execute(interaction) {
        validateControlPanel(interaction);

        const member = requireVoiceInteractionMember(interaction);

        await interaction.deferReply({
          flags: MessageFlags.Ephemeral,
        });

        await control.unlockRoom(member);

        await interaction.editReply({
          content: '🔓 Your room has been unlocked.',
          allowedMentions: { parse: [] },
        });
      },
    },

    // Claim ownership.
    {
      customId: VOICE_COMPONENT_IDS.button.claim,
      type: 'button',

      async execute(interaction) {
        validateControlPanel(interaction);

        const member = requireVoiceInteractionMember(interaction);

        await interaction.deferReply({
          flags: MessageFlags.Ephemeral,
        });

        await ownership.claim(member);

        await interaction.editReply({
          content: '👑 You are now the room owner.',
          allowedMentions: { parse: [] },
        });
      },
    },

    // Transfer ownership prompt.
    {
      customId: VOICE_COMPONENT_IDS.button.transfer,
      type: 'button',

      async execute(interaction) {
        validateControlPanel(interaction);

        const member = requireVoiceInteractionMember(interaction);

        const channel = ownership.getOwnedChannel(member);

        sessions.create(member.guild.id, member.id, channel.id, 'transfer');

        try {
          await interaction.deferReply({
            flags: MessageFlags.Ephemeral,
          });

          await interaction.editReply(createVoiceTransferPrompt());
        } catch (error: unknown) {
          sessions.discard(member.guild.id, member.id, 'transfer');

          throw error;
        }
      },
    },
  ];
}
