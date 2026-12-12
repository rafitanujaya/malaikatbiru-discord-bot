import {
  PermissionFlagsBits,
  type GuildMember,
} from 'discord.js';

import type { Ticket } from '../../../infrastructure/database/schema/index.js';
import { AppError } from '../../../shared/errors/app.error.js';
import type { TicketConfig } from '../schemas/ticket-config.schema.js';
import type {
  TicketAction,
  TicketCategory,
} from '../schemas/ticket.schema.js';

export function isRestrictedTicketCategory(
  category: TicketCategory,
): boolean {
  return (
    category === 'member_report' ||
    category === 'moderation_appeal'
  );
}

export function resolveTicketStaffRoleIds(
  config: TicketConfig,
  category: TicketCategory,
): readonly string[] {
  const categoryRoleIds = config.categories[category].staffRoleIds;

  if (categoryRoleIds.length > 0) {
    return categoryRoleIds;
  }

  if (isRestrictedTicketCategory(category)) {
    return [];
  }

  return config.staffRoleIds;
}

export function isTicketAdministrator(member: GuildMember): boolean {
  return (
    !member.user.bot &&
    (member.id === member.guild.ownerId ||
      member.permissions.has(PermissionFlagsBits.Administrator))
  );
}

export function isTicketStaff(
  member: GuildMember,
  staffRoleIds: readonly string[],
): boolean {
  if (member.user.bot) {
    return false;
  }

  if (isTicketAdministrator(member)) {
    return true;
  }

  return staffRoleIds.some((roleId) => member.roles.cache.has(roleId));
}

export function authorizeTicketAction(
  member: GuildMember,
  ticket: Ticket,
  config: TicketConfig,
  action: TicketAction,
): void {
  if (member.guild.id !== ticket.guildId || member.user.bot) {
    throwPermissionDenied();
  }

  if (ticket.status !== 'open' || ticket.provisioningStatus !== 'ready') {
    throw new AppError({
      code: 'TICKET_NOT_ACTIVE',
      category: 'CONFLICT',
      message: 'Ticket is not active',
      userMessage: 'Tiket ini sudah tidak aktif.',
    });
  }

  const staffRoleIds = resolveTicketStaffRoleIds(config, ticket.category);
  const isAdministrator = isTicketAdministrator(member);
  const isStaff = isTicketStaff(member, staffRoleIds);
  const isOwner = ticket.ownerId === member.id;
  const isAssignedStaff = ticket.claimedBy === member.id;

  switch (action) {
    case 'claim':
      if (!isStaff || isOwner) {
        throwPermissionDenied();
      }

      return;

    case 'unclaim':
      if (!isAdministrator && !(isStaff && isAssignedStaff)) {
        throwPermissionDenied();
      }

      return;

    case 'close':
      if (!isStaff && !(isOwner && config.allowMemberClose)) {
        throwPermissionDenied();
      }

      return;
  }
}

function throwPermissionDenied(): never {
  throw new AppError({
    code: 'TICKET_PERMISSION_DENIED',
    category: 'PERMISSION',
    message: 'Member is not authorized to perform this ticket action',
    userMessage: 'Kamu tidak memiliki izin untuk melakukan tindakan ini.',
  });
}