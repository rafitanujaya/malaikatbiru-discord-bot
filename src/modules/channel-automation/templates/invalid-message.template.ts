import { EmbedBuilder, type MessageCreateOptions } from 'discord.js';

import type { ContentValidationFailure } from '../validator/content.validator.js';

const FAILURE_MESSAGES: Record<ContentValidationFailure, string> = {
  IMAGE_REQUIRED:
    'Channel ini khusus buat berbagi gambar atau screenshot. Coba kirim ulang beserta gambarnya yaa!',

  VIDEO_REQUIRED: 'Channel ini khusus buat berbagi video. Jangan lupa sertakan videonya yaa!',

  MEDIA_REQUIRED: 'Jangan lupa sertakan gambar atau video di postingan kamu yaa!',

  ATTACHMENT_REQUIRED: 'Postingan di channel ini perlu menyertakan attachment.',

  CAPTION_NOT_ALLOWED: 'Channel ini khusus buat berbagi attachment tanpa caption yaa!',
};

export function createInvalidMessageNotification(
  userId: string,
  reason: ContentValidationFailure,
  durationSeconds: number,
): MessageCreateOptions {
  const embed = new EmbedBuilder()
    .setColor(0x60a5fa)
    .setAuthor({
      name: 'MALAIKAT BIRU COMMUNITY',
    })
    .setTitle('✦ Ada yang ketinggalan nih!')
    .setDescription(
      [
        FAILURE_MESSAGES[reason],
        '',
        'Pesan sebelumnya sudah dihapus. Kamu bisa coba kirim ulang kok! 💙',
      ].join('\n'),
    )
    .setFooter({
      text: `Pesan ini akan dihapus otomatis dalam ${durationSeconds} detik.`,
    });

  return {
    content: `Ups, <@${userId}>!`,

    embeds: [embed],

    allowedMentions: {
      parse: [],
      users: [userId],
    },
  };
}
