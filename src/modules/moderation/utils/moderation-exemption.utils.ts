
import type { GuildMember } from 'discord.js';

import { MODERATION_STAFF_PERMISSIONS } from '../constants/moderation-permission.constants.js';

import type { ModerationExemptionsConfig } from '../schemas/moderation-config.schema.js';

export type ModerationExemptionReason =
  | 'BOT'
  | 'GUILD_OWNER'
  | 'STAFF'
  | 'EXEMPT_ROLE'
  | 'EXEMPT_CHANNEL';

export type ModerationExemptionResult =
  | {
      readonly exempt: false;
    }
  | {
      readonly exempt: true;
      readonly reason: ModerationExemptionReason;
    };

export function evaluateModerationExemption(
  member: GuildMember,
  channelId: string,
  config: ModerationExemptionsConfig,
  parentChannelId?: string,
): ModerationExemptionResult {
  // Bots must never trigger automatic enforcement.
  if (member.user.bot) {
    return {
      exempt: true,
      reason: 'BOT',
    };
  }

  // Guild owner is always protected.
  if (member.id === member.guild.ownerId) {
    return {
      exempt: true,
      reason: 'GUILD_OWNER',
    };
  }

  // Exempt channels, including their threads.
  if (
    config.channelIds.includes(channelId) ||
    (
      parentChannelId !== undefined &&
      config.channelIds.includes(parentChannelId)
    )
  ) {
    return {
      exempt: true,
      reason: 'EXEMPT_CHANNEL',
    };
  }

  // Configured exempt roles.
  if (
    config.roleIds.some((roleId) =>
      member.roles.cache.has(roleId),
    )
  ) {
    return {
      exempt: true,
      reason: 'EXEMPT_ROLE',
    };
  }

  // Staff exemption.
  if (
    config.exemptStaff &&
    member.permissions.any(
      MODERATION_STAFF_PERMISSIONS,
    )
  ) {
    return {
      exempt: true,
      reason: 'STAFF',
    };
  }

  return {
    exempt: false,
  };
}
