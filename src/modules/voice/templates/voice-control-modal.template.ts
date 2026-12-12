import { ActionRowBuilder, ModalBuilder, TextInputBuilder, TextInputStyle } from 'discord.js';

import { VOICE_COMPONENT_IDS } from '../constants/voice-component.constants.js';

export function createVoiceRenameModal(currentName: string): ModalBuilder {
  const input = new TextInputBuilder()
    .setCustomId(VOICE_COMPONENT_IDS.input.name)
    .setLabel('Room name')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('Enter your new room name')
    .setMinLength(1)
    .setMaxLength(100)
    .setRequired(true)
    .setValue(currentName);

  const row = new ActionRowBuilder<TextInputBuilder>().addComponents(input);

  return new ModalBuilder()
    .setCustomId(VOICE_COMPONENT_IDS.modal.rename)
    .setTitle('Rename Your Room')
    .addComponents(row);
}

export function createVoiceLimitModal(currentLimit: number): ModalBuilder {
  const input = new TextInputBuilder()
    .setCustomId(VOICE_COMPONENT_IDS.input.limit)
    .setLabel('Room capacity (0–99)')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('0 for unlimited capacity')
    .setMinLength(1)
    .setMaxLength(2)
    .setRequired(true)
    .setValue(String(currentLimit));

  const row = new ActionRowBuilder<TextInputBuilder>().addComponents(input);

  return new ModalBuilder()
    .setCustomId(VOICE_COMPONENT_IDS.modal.limit)
    .setTitle('Set Room Capacity')
    .addComponents(row);
}
