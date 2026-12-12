import {
  ChannelType,
  PermissionFlagsBits,
  type Guild,
} from 'discord.js';

import { env } from '../../../config/env.js';
import type { AppDatabase } from '../../../infrastructure/database/database.js';
import type { Ticket } from '../../../infrastructure/database/schema/index.js';
import { AppError } from '../../../shared/errors/app.error.js';
import type { KeyedLock } from '../../../shared/utils/keyed-lock.utils.js';
import { TicketRepository } from '../repositories/ticket.repository.js';
import {
  ticketActionInputSchema,
  type TicketAction,
  type TicketActionInput,
} from '../schemas/ticket.schema.js';
import { createTicketChannelTopic } from '../utils/ticket-channel.utils.js';
import { authorizeTicketAction } from '../utils/ticket-permission.utils.js';
import type { TicketCleanupService } from './ticket-cleanup.service.js';
import type { TicketLogService } from './ticket-log.service.js';
import type { TicketManagementService } from './ticket-management.service.js';
import type { TicketPersistenceService } from './ticket-persistence.service.js';

export type TicketActionResult = {
  readonly ticket: Ticket;
  readonly channelDeleted: boolean;
};

const ACTION_LOG_TYPES = {
  claim: 'claimed',
  unclaim: 'unclaimed',
  close: 'closed',
} as const;

export class TicketActionService {
  private readonly repository: TicketRepository;

  constructor(
    db: AppDatabase,
    private readonly management: TicketManagementService,
    private readonly persistence: TicketPersistenceService,
    private readonly logs: TicketLogService,
    private readonly cleanup: TicketCleanupService,
    private readonly lock: KeyedLock,
  ) {
    this.repository = new TicketRepository(db);
  }

  async execute(
    guild: Guild,
    channelId: string,
    input: TicketActionInput,
  ): Promise<TicketActionResult> {
    const parsed = ticketActionInputSchema.safeParse(input);

    if (!parsed.success) {
      throw new AppError({
        code: 'TICKET_INVALID_ACTION_INPUT',
        category: 'VALIDATION',
        message: 'Invalid ticket action input',
        userMessage: 'Permintaan pengelolaan tiket tidak valid.',
      });
    }

    const data = parsed.data;

    if (
      guild.id !== env.DISCORD_GUILD_ID ||
      guild.id !== data.guildId
    ) {
      throw new AppError({
        code: 'TICKET_INVALID_GUILD',
        category: 'PERMISSION',
        message: 'Ticket action guild is invalid',
        userMessage: 'Sistem tiket tidak tersedia di server ini.',
      });
    }

    return this.lock.run(
      `ticket:action:${guild.id}:${data.ticketId}`,
      async () => {
        const ticket = this.persistence.getTicket(
          guild.id,
          data.ticketId,
        );

        if (!ticket.channelId || ticket.channelId !== channelId) {
          throw new AppError({
            code: 'TICKET_CHANNEL_MISMATCH',
            category: 'PERMISSION',
            message: 'Ticket action channel does not match',
            userMessage: 'Tindakan ini hanya tersedia di channel tiket.',
          });
        }

        const member = await guild.members.fetch({
          user: data.actorId,
          force: true,
        });

        const channel = await guild.channels.fetch(channelId, {
          force: true,
        });

        if (
          !channel ||
          channel.type !== ChannelType.GuildText ||
          channel.topic !== createTicketChannelTopic(guild.id, ticket.id) ||
          !channel.permissionsFor(member)?.has(
            PermissionFlagsBits.ViewChannel,
          )
        ) {
          throw new AppError({
            code: 'TICKET_CHANNEL_ACCESS_DENIED',
            category: 'PERMISSION',
            message: 'Member cannot access the ticket channel',
            userMessage: 'Kamu tidak memiliki akses ke channel tiket ini.',
          });
        }

        // Existing tickets remain manageable when creation is disabled.
        const config = this.management.getConfig(guild.id);

        authorizeTicketAction(member, ticket, config, data.action);

        const updated = this.applyAction(
          ticket,
          data.actorId,
          data.action,
        );

        await this.logs.publish(
          guild,
          updated,
          ACTION_LOG_TYPES[data.action],
          data.actorId,
          config.logChannelId,
        );

        if (data.action !== 'close') {
          return {
            ticket: updated,
            channelDeleted: false,
          };
        }

        const channelDeleted = await this.cleanup.deleteClosedChannel(
          guild,
          updated.id,
        );

        return {
          ticket: this.persistence.getTicket(guild.id, updated.id),
          channelDeleted,
        };
      },
    );
  }

  private applyAction(
    ticket: Ticket,
    actorId: string,
    action: TicketAction,
  ): Ticket {
    let updated: Ticket | undefined;

    switch (action) {
      case 'claim':
        if (ticket.claimedBy) {
          throw new AppError({
            code: 'TICKET_ALREADY_CLAIMED',
            category: 'CONFLICT',
            message: 'Ticket is already assigned to staff',
            userMessage: 'Tiket ini sudah ditangani oleh staff lain.',
          });
        }

        updated = this.repository.claim(
          ticket.guildId,
          ticket.id,
          actorId,
        );

        break;

      case 'unclaim':
        if (!ticket.claimedBy) {
          throw new AppError({
            code: 'TICKET_NOT_CLAIMED',
            category: 'CONFLICT',
            message: 'Ticket has no assigned staff',
            userMessage: 'Tiket ini belum diambil oleh staff.',
          });
        }

        updated = this.repository.unclaim(
          ticket.guildId,
          ticket.id,
          ticket.claimedBy,
        );

        break;

      case 'close':
        updated = this.repository.close(
          ticket.guildId,
          ticket.id,
          actorId,
        );

        break;
    }

    if (!updated) {
      throw new AppError({
        code: 'TICKET_ACTION_CONFLICT',
        category: 'CONFLICT',
        message: 'Ticket state changed during action execution',
        userMessage:
          'Status tiket telah berubah. Silakan coba kembali.',
      });
    }

    return updated;
  }
}