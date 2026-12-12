import { env } from '../../../config/env.js';
import type { AppDatabase } from '../../../infrastructure/database/database.js';
import type { Ticket } from '../../../infrastructure/database/schema/index.js';
import { AppError } from '../../../shared/errors/app.error.js';
import { TICKET_LIMITS } from '../constants/ticket.constants.js';
import { TicketRepository } from '../repositories/ticket.repository.js';
import type { TicketConfig } from '../schemas/ticket-config.schema.js';
import {
  ticketCreateInputSchema,
  type TicketCreateInput,
} from '../schemas/ticket.schema.js';

export class TicketPersistenceService {
  private readonly repository: TicketRepository;

  constructor(private readonly db: AppDatabase) {
    this.repository = new TicketRepository(db);
  }

  createPending(
    input: TicketCreateInput,
    config: TicketConfig,
  ): Ticket {
    const result = ticketCreateInputSchema.safeParse(input);

    if (!result.success) {
      throw new AppError({
        code: 'TICKET_INVALID_INPUT',
        category: 'VALIDATION',
        message: 'Invalid ticket creation input',
        userMessage: 'Judul atau deskripsi tiket tidak valid.',
        cause: result.error,
      });
    }

    const data = result.data;

    this.validateGuild(data.guildId);

    if (!config.categories[data.category].enabled) {
      throw new AppError({
        code: 'TICKET_CATEGORY_DISABLED',
        category: 'CONFLICT',
        message: 'Ticket category is disabled',
        userMessage: 'Kategori bantuan ini sedang tidak tersedia.',
      });
    }

    return this.db.transaction((tx) => {
      const repository = new TicketRepository(tx);

      const activeTickets = repository.countActiveByOwner(
        data.guildId,
        data.ownerId,
      );

      if (activeTickets >= config.maxActiveTicketsPerMember) {
        throw new AppError({
          code: 'TICKET_MEMBER_LIMIT_REACHED',
          category: 'CONFLICT',
          message: 'Member active ticket limit reached',
          userMessage: 'Kamu masih memiliki tiket bantuan yang aktif.',
        });
      }

      const occupiedSlots = repository.countOccupiedSlots(
        data.guildId,
      );

      if (occupiedSlots >= config.maxActiveTicketsPerGuild) {
        throw new AppError({
          code: 'TICKET_GUILD_LIMIT_REACHED',
          category: 'CONFLICT',
          message: 'Guild ticket capacity reached',
          userMessage:
            'Pusat Bantuan sedang penuh. Silakan coba kembali nanti.',
        });
      }

      const latestTicket = repository.findLatestByOwner(
        data.guildId,
        data.ownerId,
      );

      if (latestTicket) {
        const elapsed = Date.now() - latestTicket.createdAt.getTime();

        if (elapsed < TICKET_LIMITS.CREATION_COOLDOWN_MS) {
          throw new AppError({
            code: 'TICKET_CREATION_COOLDOWN',
            category: 'RATE_LIMIT',
            message: 'Ticket creation cooldown is active',
            userMessage:
              'Mohon tunggu sebentar sebelum membuat tiket baru.',
          });
        }
      }

      return repository.create({
        ...data,
        status: 'open',
        provisioningStatus: 'pending',
      });
    });
  }

  getTicket(guildId: string, ticketId: number): Ticket {
    this.validateGuild(guildId);

    const ticket = this.repository.findById(guildId, ticketId);

    if (!ticket) {
      throw new AppError({
        code: 'TICKET_NOT_FOUND',
        category: 'NOT_FOUND',
        message: `Ticket ${ticketId} was not found`,
        userMessage: 'Tiket bantuan tidak ditemukan.',
      });
    }

    return ticket;
  }

  getTicketByChannel(
    guildId: string,
    channelId: string,
  ): Ticket {
    this.validateGuild(guildId);

    const ticket = this.repository.findByChannelId(
      guildId,
      channelId,
    );

    if (!ticket) {
      throw new AppError({
        code: 'TICKET_CHANNEL_NOT_FOUND',
        category: 'NOT_FOUND',
        message: 'Channel is not associated with a ticket',
        userMessage: 'Channel ini bukan merupakan channel tiket.',
      });
    }

    return ticket;
  }

  private validateGuild(guildId: string): void {
    if (guildId !== env.DISCORD_GUILD_ID) {
      throw new AppError({
        code: 'TICKET_INVALID_GUILD',
        category: 'PERMISSION',
        message: 'Ticket management is unavailable in this guild',
        userMessage: 'Sistem tiket tidak tersedia di server ini.',
      });
    }
  }
}