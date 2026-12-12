import {
  ChannelType,
  OverwriteType,
  PermissionFlagsBits,
  type CategoryChannel,
  type Guild,
  type OverwriteResolvable,
} from 'discord.js';

import { AppError } from '../../../shared/errors/app.error.js';

const MEMBER_PERMISSIONS = [
  PermissionFlagsBits.ViewChannel,
  PermissionFlagsBits.SendMessages,
  PermissionFlagsBits.ReadMessageHistory,
  PermissionFlagsBits.AttachFiles,
  PermissionFlagsBits.EmbedLinks,
];

const BOT_PERMISSIONS = [
  ...MEMBER_PERMISSIONS,
  PermissionFlagsBits.ManageChannels,
  PermissionFlagsBits.ManageRoles,
];

export async function validateTicketCategory(
  guild: Guild,
  categoryId: string,
): Promise<CategoryChannel> {
  const category = await guild.channels.fetch(categoryId, {
    force: true,
  });

  if (
    !category ||
    category.type !== ChannelType.GuildCategory ||
    category.guild.id !== guild.id
  ) {
    throw new AppError({
      code: 'TICKET_CATEGORY_NOT_FOUND',
      category: 'NOT_FOUND',
      message: 'Configured ticket category was not found',
      userMessage: 'Kategori channel tiket tidak ditemukan.',
    });
  }

  const bot = await guild.members.fetchMe({ force: true });
  const permissions = category.permissionsFor(bot);

  if (
    !permissions?.has(BOT_PERMISSIONS) ||
    !bot.permissions.has(BOT_PERMISSIONS)
  ) {
    throw new AppError({
      code: 'TICKET_BOT_PERMISSION_DENIED',
      category: 'PERMISSION',
      message: 'Bot cannot provision private ticket channels',
      userMessage:
        'Aoi tidak memiliki permission yang diperlukan untuk membuat tiket.',
    });
  }

  const channels = await guild.channels.fetch();

  const childCount = channels.filter(
    (channel) => channel?.parentId === category.id,
  ).size;

  if (childCount >= 50) {
    throw new AppError({
      code: 'TICKET_CATEGORY_FULL',
      category: 'CONFLICT',
      message: 'Ticket category has reached its channel capacity',
      userMessage: 'Pusat Bantuan sedang penuh. Silakan coba kembali nanti.',
    });
  }

  return category;
}

export async function validateTicketStaffRoles(
  guild: Guild,
  staffRoleIds: readonly string[],
): Promise<void> {
  if (staffRoleIds.length === 0) {
    throw new AppError({
      code: 'TICKET_STAFF_ROLES_MISSING',
      category: 'CONFLICT',
      message: 'No staff roles configured for ticket category',
      userMessage: 'Tim bantuan untuk kategori ini belum dikonfigurasi.',
    });
  }

  const roles = await guild.roles.fetch();

  for (const roleId of staffRoleIds) {
    const role = roles.get(roleId);

    if (!role || role.id === guild.id || role.managed) {
      throw new AppError({
        code: 'TICKET_INVALID_STAFF_ROLE',
        category: 'VALIDATION',
        message: `Invalid ticket staff role: ${roleId}`,
        userMessage: 'Konfigurasi role tim bantuan tidak valid.',
      });
    }
  }
}

export function createTicketPermissionOverwrites(
  guildId: string,
  ownerId: string,
  botId: string,
  staffRoleIds: readonly string[],
): OverwriteResolvable[] {
  return [
    {
      id: guildId,
      type: OverwriteType.Role,
      deny: [PermissionFlagsBits.ViewChannel],
    },
    {
      id: ownerId,
      type: OverwriteType.Member,
      allow: MEMBER_PERMISSIONS,
    },
    {
      id: botId,
      type: OverwriteType.Member,
      allow: BOT_PERMISSIONS,
    },
    ...staffRoleIds.map(
      (roleId): OverwriteResolvable => ({
        id: roleId,
        type: OverwriteType.Role,
        allow: MEMBER_PERMISSIONS,
      }),
    ),
  ];
}

export function createTicketChannelName(ticketId: number): string {
  return `ticket-${String(ticketId).padStart(4, '0')}`;
}

export function createTicketChannelTopic(
  guildId: string,
  ticketId: number,
): string {
  return `aoi:ticket:${guildId}:${ticketId}`;
}