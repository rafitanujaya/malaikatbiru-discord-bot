import {
  and,
  count,
  desc,
  eq,
  inArray,
  isNull,
  ne,
  or,
} from 'drizzle-orm';

import type { DatabaseExecutor } from '../../../infrastructure/database/database.js';
import {
  tickets,
  type NewTicket,
  type Ticket,
} from '../../../infrastructure/database/schema/index.js';

export class TicketRepository {
  constructor(private readonly db: DatabaseExecutor) {}

  create(input: NewTicket): Ticket {
    return this.db
      .insert(tickets)
      .values(input)
      .returning()
      .get();
  }

  findById(guildId: string, ticketId: number): Ticket | undefined {
    return this.db
      .select()
      .from(tickets)
      .where(
        and(
          eq(tickets.guildId, guildId),
          eq(tickets.id, ticketId),
        ),
      )
      .get();
  }

  findByChannelId(
    guildId: string,
    channelId: string,
  ): Ticket | undefined {
    return this.db
      .select()
      .from(tickets)
      .where(
        and(
          eq(tickets.guildId, guildId),
          eq(tickets.channelId, channelId),
        ),
      )
      .get();
  }

  findLatestByOwner(
    guildId: string,
    ownerId: string,
  ): Ticket | undefined {
    return this.db
      .select()
      .from(tickets)
      .where(
        and(
          eq(tickets.guildId, guildId),
          eq(tickets.ownerId, ownerId),
        ),
      )
      .orderBy(desc(tickets.id))
      .limit(1)
      .get();
  }

  countActiveByOwner(guildId: string, ownerId: string): number {
    const result = this.db
      .select({ total: count() })
      .from(tickets)
      .where(
        and(
          eq(tickets.guildId, guildId),
          eq(tickets.ownerId, ownerId),
          eq(tickets.status, 'open'),
        ),
      )
      .get();

    return result?.total ?? 0;
  }

  countOccupiedSlots(guildId: string): number {
    const result = this.db
      .select({ total: count() })
      .from(tickets)
      .where(
        and(
          eq(tickets.guildId, guildId),
          or(
            eq(tickets.status, 'open'),
            ne(tickets.provisioningStatus, 'deleted'),
          ),
        ),
      )
      .get();

    return result?.total ?? 0;
  }

  markReady(
    guildId: string,
    ticketId: number,
    channelId: string,
  ): Ticket | undefined {
    return this.db
      .update(tickets)
      .set({
        channelId,
        provisioningStatus: 'ready',
        errorCode: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(tickets.guildId, guildId),
          eq(tickets.id, ticketId),
          eq(tickets.status, 'open'),
          eq(tickets.provisioningStatus, 'pending'),
        ),
      )
      .returning()
      .get();
  }

  markCreationFailed(
    guildId: string,
    ticketId: number,
    errorCode: string,
  ): Ticket | undefined {
    const now = new Date();

    return this.db
      .update(tickets)
      .set({
        status: 'closed',
        provisioningStatus: 'deleted',
        errorCode,
        closedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(tickets.guildId, guildId),
          eq(tickets.id, ticketId),
          eq(tickets.status, 'open'),
          eq(tickets.provisioningStatus, 'pending'),
          isNull(tickets.channelId),
        ),
      )
      .returning()
      .get();
  }

  markProvisioningUnknown(
    guildId: string,
    ticketId: number,
    errorCode: string,
  ): Ticket | undefined {
    return this.db
      .update(tickets)
      .set({
        provisioningStatus: 'unknown',
        errorCode,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(tickets.guildId, guildId),
          eq(tickets.id, ticketId),
          eq(tickets.status, 'open'),
          eq(tickets.provisioningStatus, 'pending'),
        ),
      )
      .returning()
      .get();
  }

  claim(
    guildId: string,
    ticketId: number,
    staffId: string,
  ): Ticket | undefined {
    return this.db
      .update(tickets)
      .set({
        claimedBy: staffId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(tickets.guildId, guildId),
          eq(tickets.id, ticketId),
          eq(tickets.status, 'open'),
          eq(tickets.provisioningStatus, 'ready'),
          isNull(tickets.claimedBy),
        ),
      )
      .returning()
      .get();
  }

  unclaim(
    guildId: string,
    ticketId: number,
    assignedStaffId: string,
  ): Ticket | undefined {
    return this.db
      .update(tickets)
      .set({
        claimedBy: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(tickets.guildId, guildId),
          eq(tickets.id, ticketId),
          eq(tickets.status, 'open'),
          eq(tickets.provisioningStatus, 'ready'),
          eq(tickets.claimedBy, assignedStaffId),
        ),
      )
      .returning()
      .get();
  }

  close(
    guildId: string,
    ticketId: number,
    actorId: string,
  ): Ticket | undefined {
    const now = new Date();

    return this.db
      .update(tickets)
      .set({
        status: 'closed',
        closedBy: actorId,
        closedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(tickets.guildId, guildId),
          eq(tickets.id, ticketId),
          eq(tickets.status, 'open'),
          eq(tickets.provisioningStatus, 'ready'),
        ),
      )
      .returning()
      .get();
  }

  markChannelDeleted(
    guildId: string,
    ticketId: number,
  ): Ticket | undefined {
    return this.db
      .update(tickets)
      .set({
        provisioningStatus: 'deleted',
        errorCode: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(tickets.guildId, guildId),
          eq(tickets.id, ticketId),
          eq(tickets.status, 'closed'),
        ),
      )
      .returning()
      .get();
  }

  markChannelDeletionFailed(
    guildId: string,
    ticketId: number,
    errorCode: string,
  ): Ticket | undefined {
    return this.db
      .update(tickets)
      .set({
        provisioningStatus: 'failed',
        errorCode,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(tickets.guildId, guildId),
          eq(tickets.id, ticketId),
          eq(tickets.status, 'closed'),
          ne(tickets.provisioningStatus, 'deleted'),
        ),
      )
      .returning()
      .get();
  }

  findPendingCleanup(guildId: string): Ticket[] {
    return this.db
      .select()
      .from(tickets)
      .where(
        and(
          eq(tickets.guildId, guildId),
          eq(tickets.status, 'closed'),
          inArray(tickets.provisioningStatus, [
            'ready',
            'failed',
            'unknown',
          ]),
        ),
      )
      .all();
  }
}