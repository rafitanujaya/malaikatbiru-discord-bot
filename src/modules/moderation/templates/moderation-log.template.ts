import { EmbedBuilder } from 'discord.js';

import type { ModerationCase } from '../../../infrastructure/database/schema/index.js';
import {
  MODERATION_ACTION_COLORS,
  MODERATION_ACTION_LABELS,
  MODERATION_SOURCE_LABELS,
  MODERATION_STATUS_COLORS,
  MODERATION_STATUS_LABELS,
} from '../constants/moderation-template.constants.js';
import { formatModerationDuration } from '../utils/moderation-duration.utils.js';

export function createModerationLogEmbed(
  moderationCase: ModerationCase,
): EmbedBuilder {
  const color =
    moderationCase.status === 'completed'
      ? MODERATION_ACTION_COLORS[moderationCase.action]
      : MODERATION_STATUS_COLORS[moderationCase.status];

  const embed = new EmbedBuilder()
    .setColor(color)
    .setAuthor({
      name: 'MALAIKAT BIRU COMMUNITY',
    })
    .setTitle(`✦ Moderation Case #${moderationCase.id}`)
    .addFields(
      {
        name: 'Action',
        value: MODERATION_ACTION_LABELS[moderationCase.action],
        inline: true,
      },
      {
        name: 'Status',
        value: MODERATION_STATUS_LABELS[moderationCase.status],
        inline: true,
      },
      {
        name: 'Source',
        value: MODERATION_SOURCE_LABELS[moderationCase.source],
        inline: true,
      },
      {
        name: 'Member',
        value: `<@${moderationCase.targetId}>\n\`${moderationCase.targetId}\``,
        inline: true,
      },
      {
        name: 'Moderator',
        value: moderationCase.moderatorId
          ? `<@${moderationCase.moderatorId}>\n\`${moderationCase.moderatorId}\``
          : 'System',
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
    .setTimestamp(moderationCase.updatedAt);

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
      value: `<t:${timestamp}:F>\n<t:${timestamp}:R>`,
      inline: true,
    });
  }

  if (moderationCase.relatedCaseId !== null) {
    embed.addFields({
      name: 'Related Case',
      value: `#${moderationCase.relatedCaseId}`,
      inline: true,
    });
  }

  if (moderationCase.errorCode) {
    embed.addFields({
      name: 'Error Code',
      value: moderationCase.errorCode,
    });
  }

  return embed;
}