
import { PermissionFlagsBits } from 'discord.js';

import type { ModerationAction } from '../schemas/moderation-action.schema.js';

export const MODERATION_ACTION_PERMISSIONS = {
  warn: PermissionFlagsBits.ModerateMembers,

  timeout: PermissionFlagsBits.ModerateMembers,

  untimeout: PermissionFlagsBits.ModerateMembers,

  kick: PermissionFlagsBits.KickMembers,

  ban: PermissionFlagsBits.BanMembers,

  unban: PermissionFlagsBits.BanMembers,
} as const satisfies Record<
  ModerationAction,
  bigint
>;

export const MODERATION_STAFF_PERMISSIONS = [
  PermissionFlagsBits.Administrator,
  PermissionFlagsBits.ManageGuild,
  PermissionFlagsBits.ManageMessages,
  PermissionFlagsBits.ModerateMembers,
  PermissionFlagsBits.KickMembers,
  PermissionFlagsBits.BanMembers,
] as const;
