import {
  ActionRowBuilder,
  UserSelectMenuBuilder,
  type InteractionEditReplyOptions,
} from 'discord.js';

import { VOICE_COMPONENT_IDS } from '../constants/voice-component.constants.js';

export function createVoiceTransferPrompt(): InteractionEditReplyOptions {
  const select = new UserSelectMenuBuilder()
    .setCustomId(VOICE_COMPONENT_IDS.select.transfer)
    .setPlaceholder('Select the new room owner')
    .setMinValues(1)
    .setMaxValues(1);

  const row = new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(select);

  return {
    content: [
      '**✦ Transfer Room Ownership**',
      '',
      'Select a member inside your current voice room.',
      'The selected member will become the new room owner.',
    ].join('\n'),

    components: [row],

    allowedMentions: {
      parse: [],
    },
  };
}
