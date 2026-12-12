import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  type MessageCreateOptions,
} from 'discord.js';

import { VOICE_COMPONENT_IDS } from '../constants/voice-component.constants.js';

export function createVoiceControlPanel(): MessageCreateOptions {
  const embed = new EmbedBuilder()
    .setColor(0x60a5fa)
    .setAuthor({
      name: 'MALAIKAT BIRU COMMUNITY',
    })
    .setTitle('✦ Your Room, Your Rules!')
    .setDescription(
      [
        'Selamat datang di Voice Lounge, Adventurers! 💙',
        '',
        'Buat temporary voice room melalui **Join to Create** dan gunakan control panel di bawah untuk mengatur room kamu.',
      ].join('\n'),
    )
    .addFields(
      {
        name: '✏️ Rename',
        value: 'Ubah nama room.',
        inline: true,
      },
      {
        name: '👥 Limit',
        value: 'Atur kapasitas room.',
        inline: true,
      },
      {
        name: '🔒 Lock',
        value: 'Batasi akses masuk.',
        inline: true,
      },
      {
        name: '🔓 Unlock',
        value: 'Buka kembali akses room.',
        inline: true,
      },
      {
        name: '👑 Claim',
        value: 'Ambil ownership jika owner tidak ada.',
        inline: true,
      },
      {
        name: '🔄 Transfer',
        value: 'Pindahkan ownership room.',
        inline: true,
      },
    )
    .setFooter({
      text: 'Aoi • Voice Management System',
    });

  const managementRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(VOICE_COMPONENT_IDS.button.rename)
      .setLabel('Rename')
      .setEmoji('✏️')
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId(VOICE_COMPONENT_IDS.button.limit)
      .setLabel('Limit')
      .setEmoji('👥')
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId(VOICE_COMPONENT_IDS.button.lock)
      .setLabel('Lock')
      .setEmoji('🔒')
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId(VOICE_COMPONENT_IDS.button.unlock)
      .setLabel('Unlock')
      .setEmoji('🔓')
      .setStyle(ButtonStyle.Secondary),
  );

  const ownershipRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(VOICE_COMPONENT_IDS.button.claim)
      .setLabel('Claim')
      .setEmoji('👑')
      .setStyle(ButtonStyle.Primary),

    new ButtonBuilder()
      .setCustomId(VOICE_COMPONENT_IDS.button.transfer)
      .setLabel('Transfer')
      .setEmoji('🔄')
      .setStyle(ButtonStyle.Secondary),
  );

  return {
    embeds: [embed],

    components: [managementRow, ownershipRow],

    allowedMentions: {
      parse: [],
    },
  };
}
