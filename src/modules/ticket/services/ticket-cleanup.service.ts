import {
  ChannelType,
  DiscordAPIError,
  RESTJSONErrorCodes,
  type Guild,
} from 'discord.js';

import { env } from '../../../config/env.js';
import type { AppDatabase } from '../../../infrastructure/database/database.js';
import type { Ticket } from '../../../infrastructure/database/schema/index.js';
import { logger } from '../../../infrastructure/logger/logger.js';
import type { KeyedLock } from '../../../shared/utils/keyed-lock.utils.js';
import { TICKET_MODULE_NAME } from '../constants/ticket.constants.js';
import { TicketRepository } from '../repositories/ticket.repository.js';
import { createTicketChannelTopic } from '../utils/ticket-channel.utils.js';

export class TicketCleanupService {
  private readonly logger = logger.child({
    module: TICKET_MODULE_NAME,
    feature: 'cleanup',
  });

  private readonly repository: TicketRepository;

  constructor(
    db: AppDatabase,
    private readonly lock: KeyedLock,
  ) {
    this.repository = new TicketRepository(db);
  }

  async deleteClosedChannel(
    guild: Guild,
    ticketId: number,
  ): Promise<boolean> {
    if (guild.id !== env.DISCORD_GUILD_ID) {
      return false;
    }

    return this.lock.run(
      `ticket:cleanup:${guild.id}:${ticketId}`,
      async () => {
        const ticket = this.repository.findById(guild.id, ticketId);

        if (!ticket || ticket.status !== 'closed') {
          return false;
        }

        if (ticket.provisioningStatus === 'deleted') {
          return true;
        }

        if (!ticket.channelId) {
          return this.recordFailure(
            ticket,
            'TICKET_CHANNEL_ID_MISSING',
          );
        }

        try {
          const channel = await guild.channels.fetch(ticket.channelId, {
            force: true,
          });

          if (!channel) {
            return this.recordFailure(
              ticket,
              'TICKET_CHANNEL_UNCONFIRMED',
            );
          }

          const expectedTopic = createTicketChannelTopic(
            guild.id,
            ticket.id,
          );

          if (
            channel.type !== ChannelType.GuildText ||
            channel.guild.id !== guild.id ||
            channel.topic !== expectedTopic
          ) {
            return this.recordFailure(
              ticket,
              'TICKET_CHANNEL_IDENTITY_MISMATCH',
            );
          }

          if (!channel.deletable) {
            return this.recordFailure(
              ticket,
              'TICKET_CHANNEL_NOT_DELETABLE',
            );
          }

          await channel.delete(`Aoi support ticket #${ticket.id} closed`);
        } catch (error: unknown) {
          if (!this.isUnknownChannel(error)) {
            return this.recordFailure(
              ticket,
              'TICKET_CHANNEL_DELETION_FAILED',
            );
          }
        }

        return this.recordDeleted(ticket);
      },
    );
  }

  async cleanup(guild: Guild): Promise<void> {
    if (guild.id !== env.DISCORD_GUILD_ID) {
      return;
    }

    const tickets = this.repository
      .findPendingCleanup(guild.id)
      .slice(0, 10);

    for (const ticket of tickets) {
      await this.deleteClosedChannel(guild, ticket.id);
    }
  }

  private recordDeleted(ticket: Ticket): boolean {
    const updated = this.repository.markChannelDeleted(
      ticket.guildId,
      ticket.id,
    );

    if (!updated) {
      this.logger.error(
        {
          guildId: ticket.guildId,
          ticketId: ticket.id,
        },
        'Unable to finalize ticket channel deletion',
      );

      return false;
    }

    this.logger.info(
      {
        guildId: ticket.guildId,
        ticketId: ticket.id,
        channelId: ticket.channelId,
      },
      'Ticket channel deletion confirmed',
    );

    return true;
  }

  private recordFailure(ticket: Ticket, errorCode: string): false {
    this.repository.markChannelDeletionFailed(
      ticket.guildId,
      ticket.id,
      errorCode,
    );

    this.logger.warn(
      {
        guildId: ticket.guildId,
        ticketId: ticket.id,
        channelId: ticket.channelId,
        errorCode,
      },
      'Ticket channel cleanup failed',
    );

    return false;
  }

  private isUnknownChannel(error: unknown): boolean {
    return (
      error instanceof DiscordAPIError &&
      error.code === RESTJSONErrorCodes.UnknownChannel
    );
  }
}