import { and, eq, sql } from 'drizzle-orm';

import type { DatabaseExecutor } from '../../../infrastructure/database/database.js';

import {
  channelAutomationStates,
  type ChannelAutomationState,
} from '../../../infrastructure/database/schema/index.js';

export class ChannelAutomationStateRepository {
  constructor(private readonly db: DatabaseExecutor) {}

  findById(guildId: string, channelId: string): ChannelAutomationState | undefined {
    return this.db
      .select()
      .from(channelAutomationStates)
      .where(this.channelCondition(guildId, channelId))
      .get();
  }

  findByGuildId(guildId: string): ChannelAutomationState[] {
    return this.db
      .select()
      .from(channelAutomationStates)
      .where(eq(channelAutomationStates.guildId, guildId))
      .all();
  }

  ensure(guildId: string, channelId: string): void {
    this.db
      .insert(channelAutomationStates)
      .values({
        guildId,
        channelId,
      })
      .onConflictDoNothing({
        target: [channelAutomationStates.guildId, channelAutomationStates.channelId],
      })
      .run();
  }

  incrementMessageCount(guildId: string, channelId: string): ChannelAutomationState {
    const now = new Date();

    return this.db
      .insert(channelAutomationStates)
      .values({
        guildId,
        channelId,
        stickyMessageCount: 1,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [channelAutomationStates.guildId, channelAutomationStates.channelId],
        set: {
          stickyMessageCount: sql<number>`
            ${channelAutomationStates.stickyMessageCount} + 1
          `,
          updatedAt: now,
        },
      })
      .returning()
      .get();
  }

  markStickyPublished(
    guildId: string,
    channelId: string,
    messageId: string,
    postedAt: Date = new Date(),
  ): ChannelAutomationState {
    const now = new Date();

    return this.db
      .insert(channelAutomationStates)
      .values({
        guildId,
        channelId,
        stickyMessageId: messageId,
        stickyMessageCount: 0,
        stickyLastPostedAt: postedAt,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [channelAutomationStates.guildId, channelAutomationStates.channelId],
        set: {
          stickyMessageId: messageId,
          stickyMessageCount: 0,
          stickyLastPostedAt: postedAt,
          updatedAt: now,
        },
      })
      .returning()
      .get();
  }

  clearSticky(guildId: string, channelId: string): void {
    this.db
      .update(channelAutomationStates)
      .set({
        stickyMessageId: null,
        stickyMessageCount: 0,
        stickyLastPostedAt: null,
        updatedAt: new Date(),
      })
      .where(this.channelCondition(guildId, channelId))
      .run();
  }

  delete(guildId: string, channelId: string): boolean {
    const result = this.db
      .delete(channelAutomationStates)
      .where(this.channelCondition(guildId, channelId))
      .run();

    return result.changes > 0;
  }

  private channelCondition(guildId: string, channelId: string) {
    return and(
      eq(channelAutomationStates.guildId, guildId),
      eq(channelAutomationStates.channelId, channelId),
    );
  }
}
