import { MessageFlags } from 'discord.js';

import type { BotComponent } from '../../../core/types/component.types.js';

import { AppError } from '../../../shared/errors/app.error.js';

import { VOICE_COMPONENT_IDS } from '../constants/voice-component.constants.js';

import type { VoiceControlService } from '../services/voice-control.service.js';

import type { VoiceInteractionSessionService } from '../services/voice-interaction-session.service.js';

import {
  requireVoiceInteractionMember,
  validateVoiceSessionChannel,
} from '../utils/voice-interaction.utils.js';

export function createVoiceModalComponents(
  control: VoiceControlService,
  sessions: VoiceInteractionSessionService,
): BotComponent<'modal'>[] {
  return [
    // Rename room submission.
    {
      customId: VOICE_COMPONENT_IDS.modal.rename,
      type: 'modal',

      async execute(interaction) {
        const member = requireVoiceInteractionMember(interaction);

        const session = sessions.consume(member.guild.id, member.id, 'rename');

        const name = interaction.fields.getTextInputValue(VOICE_COMPONENT_IDS.input.name);

        await interaction.deferReply({
          flags: MessageFlags.Ephemeral,
        });

        validateVoiceSessionChannel(member, session.channelId);

        await control.rename(member, name);

        await interaction.editReply({
          content: '✏️ Your room name has been updated.',
          allowedMentions: { parse: [] },
        });
      },
    },

    // Room capacity submission.
    {
      customId: VOICE_COMPONENT_IDS.modal.limit,
      type: 'modal',

      async execute(interaction) {
        const member = requireVoiceInteractionMember(interaction);

        const session = sessions.consume(member.guild.id, member.id, 'limit');

        const rawLimit = interaction.fields
          .getTextInputValue(VOICE_COMPONENT_IDS.input.limit)
          .trim();

        // Reject decimals and non-numeric input.
        if (!/^\d{1,2}$/.test(rawLimit)) {
          throw new AppError({
            code: 'VOICE_INVALID_LIMIT_INPUT',
            category: 'VALIDATION',
            message: 'Room limit input is invalid',
            userMessage: 'Please enter a whole number between 0 and 99.',
          });
        }

        const limit = Number(rawLimit);

        await interaction.deferReply({
          flags: MessageFlags.Ephemeral,
        });

        validateVoiceSessionChannel(member, session.channelId);

        await control.setLimit(member, limit);

        await interaction.editReply({
          content:
            limit === 0
              ? '👥 Your room now has unlimited capacity.'
              : `👥 Your room capacity is now ${limit}.`,
          allowedMentions: { parse: [] },
        });
      },
    },
  ];
}
