import { MessageFlags } from 'discord.js';

import type { BotComponent } from '../../../core/types/component.types.js';

import { AppError } from '../../../shared/errors/app.error.js';

import { VOICE_COMPONENT_IDS } from '../constants/voice-component.constants.js';

import type { VoiceOwnershipService } from '../services/voice-ownership.service.js';

import type { VoiceInteractionSessionService } from '../services/voice-interaction-session.service.js';

import {
  requireVoiceInteractionMember,
  validateVoiceSessionChannel,
} from '../utils/voice-interaction.utils.js';

export function createVoiceTransferComponent(
  ownership: VoiceOwnershipService,
  sessions: VoiceInteractionSessionService,
): BotComponent<'select'> {
  return {
    customId: VOICE_COMPONENT_IDS.select.transfer,
    type: 'select',

    async execute(interaction) {
      if (!interaction.isUserSelectMenu()) {
        throw new AppError({
          code: 'VOICE_INVALID_TRANSFER_COMPONENT',
          category: 'VALIDATION',
          message: 'Invalid ownership transfer component type',
        });
      }

      const member = requireVoiceInteractionMember(interaction);

      const session = sessions.consume(member.guild.id, member.id, 'transfer');

      const targetId = interaction.values[0];

      if (!targetId || targetId === member.id) {
        throw new AppError({
          code: 'VOICE_INVALID_TRANSFER_TARGET',
          category: 'VALIDATION',
          message: 'Invalid ownership transfer target',
          userMessage: 'Please select another member in your room.',
        });
      }

      await interaction.deferReply({
        flags: MessageFlags.Ephemeral,
      });

      validateVoiceSessionChannel(member, session.channelId);

      const channel = ownership.getOwnedChannel(member);

      const target = channel.members.get(targetId);

      if (!target || target.user.bot) {
        throw new AppError({
          code: 'VOICE_TRANSFER_TARGET_UNAVAILABLE',
          category: 'VALIDATION',
          message: 'Selected member is unavailable in the room',
          userMessage: 'The selected member must be inside your room.',
        });
      }

      await ownership.transfer(member, target);

      await interaction.editReply({
        content: `👑 Room ownership has been transferred to <@${target.id}>.`,
        allowedMentions: {
          parse: [],
        },
      });
    },
  };
}
