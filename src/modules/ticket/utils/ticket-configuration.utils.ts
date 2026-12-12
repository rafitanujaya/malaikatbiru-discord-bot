import {
  ChannelType,
  PermissionFlagsBits,
  type Guild,
  type TextChannel,
} from 'discord.js';

import { AppError } from '../../../shared/errors/app.error.js';
import { TICKET_CATEGORIES } from '../constants/ticket.constants.js';
import type { TicketConfig } from '../schemas/ticket-config.schema.js';
import {
  validateTicketCategory,
  validateTicketStaffRoles,
} from './ticket-channel.utils.js';
import { resolveTicketStaffRoleIds } from './ticket-permission.utils.js';

export async function validateTicketTextChannel(
  guild: Guild,
  channelId: string,
  privateChannel = false,
): Promise<TextChannel> {
  const channel = await guild.channels.fetch(channelId, { force: true });

  if (!channel || channel.type !== ChannelType.GuildText) {
    throw new AppError({
      code: 'TICKET_INVALID_TEXT_CHANNEL',
      category: 'VALIDATION',
      message: 'Invalid ticket text channel',
      userMessage: 'Channel yang dipilih tidak valid.',
    });
  }

  const bot = await guild.members.fetchMe({ force: true });

  if (
    !channel.permissionsFor(bot)?.has([
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.EmbedLinks,
      PermissionFlagsBits.ReadMessageHistory,
    ])
  ) {
    throw new AppError({
      code: 'TICKET_CHANNEL_PERMISSION_DENIED',
      category: 'PERMISSION',
      message: 'Bot cannot access the configured ticket channel',
      userMessage: 'Aoi tidak memiliki permission yang diperlukan.',
    });
  }

  if (
    privateChannel &&
    channel.permissionsFor(guild.roles.everyone)?.has(
      PermissionFlagsBits.ViewChannel,
    )
  ) {
    throw new AppError({
      code: 'TICKET_LOG_CHANNEL_NOT_PRIVATE',
      category: 'PERMISSION',
      message: 'Ticket log channel is not private',
      userMessage: 'Channel log tiket harus bersifat private.',
    });
  }

  return channel;
}

export async function validateTicketConfiguration(
  guild: Guild,
  config: TicketConfig,
): Promise<void> {
  if (
    !config.panelChannelId ||
    !config.ticketCategoryId ||
    !config.logChannelId
  ) {
    throw new AppError({
      code: 'TICKET_CONFIG_INCOMPLETE',
      category: 'CONFLICT',
      message: 'Ticket configuration is incomplete',
      userMessage: 'Konfigurasi Pusat Bantuan belum lengkap.',
    });
  }

  await validateTicketTextChannel(guild, config.panelChannelId);
  await validateTicketTextChannel(guild, config.logChannelId, true);
  await validateTicketCategory(guild, config.ticketCategoryId);

  const enabledCategories = TICKET_CATEGORIES.filter(
    (category) => config.categories[category].enabled,
  );

  if (enabledCategories.length === 0) {
    throw new AppError({
      code: 'TICKET_NO_ENABLED_CATEGORIES',
      category: 'CONFLICT',
      message: 'No ticket categories are enabled',
      userMessage: 'Minimal satu kategori bantuan harus tersedia.',
    });
  }

  const roleIds = [
    ...new Set(
      enabledCategories.flatMap((category) =>
        resolveTicketStaffRoleIds(config, category),
      ),
    ),
  ];

  await validateTicketStaffRoles(guild, roleIds);

  for (const category of enabledCategories) {
    if (resolveTicketStaffRoleIds(config, category).length === 0) {
      throw new AppError({
        code: 'TICKET_CATEGORY_STAFF_MISSING',
        category: 'CONFLICT',
        message: `Missing staff roles for ${category}`,
        userMessage: 'Role staff pada kategori bantuan belum lengkap.',
      });
    }
  }
}