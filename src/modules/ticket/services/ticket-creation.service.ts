import {
  ChannelType,
  type Guild,
  type TextChannel,
} from 'discord.js';

import type { AppDatabase } from '../../../infrastructure/database/database.js';
import type { Ticket } from '../../../infrastructure/database/schema/index.js';
import { logger } from '../../../infrastructure/logger/logger.js';
import { AppError } from '../../../shared/errors/app.error.js';
import type { KeyedLock } from '../../../shared/utils/keyed-lock.utils.js';
import { TICKET_MODULE_NAME } from '../constants/ticket.constants.js';
import { TicketRepository } from '../repositories/ticket.repository.js';
import {
  ticketCreateInputSchema,
  type TicketCreateInput,
} from '../schemas/ticket.schema.js';
import {
  createTicketChannelName,
  createTicketChannelTopic,
  createTicketPermissionOverwrites,
  validateTicketCategory,
  validateTicketStaffRoles,
} from '../utils/ticket-channel.utils.js';
import { resolveTicketStaffRoleIds } from '../utils/ticket-permission.utils.js';
import type { TicketManagementService } from './ticket-management.service.js';
import type { TicketPersistenceService } from './ticket-persistence.service.js';

export type TicketCreationResult = {
  readonly ticket: Ticket;
  readonly channel: TextChannel;
};

export class TicketCreationService {
  private readonly logger = logger.child({
    module: TICKET_MODULE_NAME,
    feature: 'creation',
  });

  private readonly repository: TicketRepository;

  constructor(
    db: AppDatabase,
    private readonly management: TicketManagementService,
    private readonly persistence: TicketPersistenceService,
    private readonly lock: KeyedLock,
  ) {
    this.repository = new TicketRepository(db);
  }

  async create(
    guild: Guild,
    input: TicketCreateInput,
  ): Promise<TicketCreationResult> {
    const parsed = ticketCreateInputSchema.safeParse(input);

    if (!parsed.success) {
      throw new AppError({
        code: 'TICKET_INVALID_INPUT',
        category: 'VALIDATION',
        message: 'Invalid ticket creation input',
        userMessage: 'Judul atau deskripsi tiket tidak valid.',
      });
    }

    const data = parsed.data;

    if (guild.id !== data.guildId) {
      throw new AppError({
        code: 'TICKET_GUILD_MISMATCH',
        category: 'PERMISSION',
        message: 'Ticket guild does not match the Discord guild',
        userMessage: 'Permintaan tiket tidak valid.',
      });
    }

    return this.lock.run(`ticket:create:${guild.id}`, async () => {
      const config = this.management.requireActiveConfig(guild.id);

      if (!config.categories[data.category].enabled) {
        throw new AppError({
          code: 'TICKET_CATEGORY_DISABLED',
          category: 'CONFLICT',
          message: 'Requested ticket category is disabled',
          userMessage: 'Kategori bantuan ini sedang tidak tersedia.',
        });
      }

      const member = await guild.members.fetch({
        user: data.ownerId,
        force: true,
      });

      if (member.user.bot || member.pending) {
        throw new AppError({
          code: 'TICKET_MEMBER_NOT_ELIGIBLE',
          category: 'PERMISSION',
          message: 'Member is not eligible to create a ticket',
          userMessage: 'Kamu belum dapat membuat tiket bantuan.',
        });
      }

      const staffRoleIds = resolveTicketStaffRoleIds(
        config,
        data.category,
      );

      const categoryId = config.ticketCategoryId;

      if (!categoryId) {
        throw new AppError({
          code: 'TICKET_CATEGORY_NOT_CONFIGURED',
          category: 'CONFLICT',
          message: 'Ticket channel category is not configured',
          userMessage: 'Pusat Bantuan belum dikonfigurasi.',
        });
      }

      await validateTicketStaffRoles(guild, staffRoleIds);

      const category = await validateTicketCategory(
        guild,
        categoryId,
      );

      const bot = guild.members.me;

      if (!bot) {
        throw new AppError({
          code: 'TICKET_BOT_MEMBER_UNAVAILABLE',
          category: 'INTERNAL',
          message: 'Bot guild member is unavailable',
          userMessage: 'Aoi belum siap membuat tiket.',
        });
      }

      const currentConfig = this.management.requireActiveConfig(
        guild.id,
      );

      if (
        JSON.stringify(currentConfig) !== JSON.stringify(config)
      ) {
        throw new AppError({
          code: 'TICKET_CONFIG_CHANGED',
          category: 'CONFLICT',
          message: 'Ticket configuration changed during provisioning',
          userMessage:
            'Konfigurasi Pusat Bantuan baru saja berubah. Silakan coba kembali.',
        });
      }

      const ticket = this.persistence.createPending(
        data,
        currentConfig,
      );

      let channel: TextChannel;

      try {
        channel = await guild.channels.create({
          name: createTicketChannelName(ticket.id),
          type: ChannelType.GuildText,
          parent: category.id,
          topic: createTicketChannelTopic(guild.id, ticket.id),
          permissionOverwrites: createTicketPermissionOverwrites(
            guild.id,
            member.id,
            bot.id,
            staffRoleIds,
          ),
          reason: `Aoi support ticket #${ticket.id}`,
        });
      } catch {
        this.recordUnknownProvisioning(
          ticket,
          'TICKET_CHANNEL_CREATION_UNCONFIRMED',
        );

        this.logger.warn(
          {
            guildId: guild.id,
            ticketId: ticket.id,
            ownerId: ticket.ownerId,
          },
          'Ticket channel creation could not be confirmed',
        );

        throw new AppError({
          code: 'TICKET_CHANNEL_CREATION_UNCONFIRMED',
          category: 'EXTERNAL_SERVICE',
          message: 'Unable to confirm ticket channel creation',
          userMessage:
            'Pembuatan tiket belum dapat dikonfirmasi. Hubungi staff sebelum mencoba kembali.',
        });
      }

      try {
        const readyTicket = this.repository.markReady(
          guild.id,
          ticket.id,
          channel.id,
        );

        if (!readyTicket) {
          throw new Error('Ticket provisioning state conflict');
        }

        this.logger.info(
          {
            guildId: guild.id,
            ticketId: readyTicket.id,
            ownerId: readyTicket.ownerId,
            channelId: channel.id,
            category: readyTicket.category,
          },
          'Support ticket created',
        );

        return {
          ticket: readyTicket,
          channel,
        };
      } catch {
        this.recordUnknownProvisioning(
          ticket,
          'TICKET_FINALIZATION_FAILED',
        );

        this.logger.error(
          {
            guildId: guild.id,
            ticketId: ticket.id,
            channelId: channel.id,
          },
          'Ticket channel exists but persistence could not be confirmed',
        );

        throw new AppError({
          code: 'TICKET_FINALIZATION_FAILED',
          category: 'INTERNAL',
          message: 'Unable to finalize ticket provisioning',
          userMessage:
            'Channel tiket telah dibuat, tetapi pencatatannya belum berhasil dikonfirmasi. Hubungi staff.',
        });
      }
    });
  }

  private recordUnknownProvisioning(
    ticket: Ticket,
    errorCode: string,
  ): void {
    try {
      const updated = this.repository.markProvisioningUnknown(
        ticket.guildId,
        ticket.id,
        errorCode,
      );

      if (!updated) {
        this.logger.warn(
          {
            guildId: ticket.guildId,
            ticketId: ticket.id,
            errorCode,
          },
          'Ticket provisioning state could not be transitioned',
        );
      }
    } catch {
      this.logger.error(
        {
          guildId: ticket.guildId,
          ticketId: ticket.id,
          errorCode,
        },
        'Failed to persist unknown ticket provisioning state',
      );
    }
  }
}