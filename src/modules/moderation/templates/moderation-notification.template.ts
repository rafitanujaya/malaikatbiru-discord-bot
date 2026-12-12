import { EmbedBuilder } from 'discord.js';

import type { ModerationCase } from '../../../infrastructure/database/schema/index.js';
import {
  MODERATION_ACTION_COLORS,
  MODERATION_ACTION_LABELS,
} from '../constants/moderation-template.constants.js';
import type { ModerationAction } from '../schemas/moderation-action.schema.js';
import { formatModerationDuration } from '../utils/moderation-duration.utils.js';

const NOTIFICATION_DESCRIPTIONS = {
  warn: 'You have received an official warning.',
  timeout: 'Your communication access has been temporarily restricted.',
  untimeout: 'Your communication restriction has been removed.',
  kick: 'You have been removed from the server.',
  ban: 'You have been banned from the server.',
  unban: 'Your ban from the server has been removed.',
} as const satisfies Record<ModerationAction, string>;

export function createModerationNotificationEmbed(
  guildName: string,
  moderationCase: ModerationCase,
): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setColor(MODERATION_ACTION_COLORS[moderationCase.action])
    .setAuthor({
      name: guildName,
    })
    .setTitle(`✦ ${MODERATION_ACTION_LABELS[moderationCase.action]}`)
    .setDescription(NOTIFICATION_DESCRIPTIONS[moderationCase.action])
    .addFields(
      {
        name: 'Case ID',
        value: `#${moderationCase.id}`,
        inline: true,
      },
      {
        name: 'Action',
        value: MODERATION_ACTION_LABELS[moderationCase.action],
        inline: true,
      },
      {
        name: 'Reason',
        value: moderationCase.reason,
      },
    )
    .setFooter({
      text: 'Aoi • Moderation & Security System',
    })
    .setTimestamp(moderationCase.completedAt ?? moderationCase.updatedAt);

  if (moderationCase.durationMs !== null) {
    embed.addFields({
      name: 'Duration',
      value: formatModerationDuration(moderationCase.durationMs),
      inline: true,
    });
  }

  if (moderationCase.expiresAt) {
    const timestamp = Math.floor(moderationCase.expiresAt.getTime() / 1000);

    embed.addFields({
      name: 'Expires At',
      value: `<t:${timestamp}:F>`,
    });
  }

  return embed;
}