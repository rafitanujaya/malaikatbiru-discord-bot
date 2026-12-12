import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { guildConfigs } from './guild-config.schema.js';

export const channelAutomationStates = sqliteTable(
  'channel_automation_states',
  {
    guildId: text('guild_id')
      .notNull()
      .references(() => guildConfigs.guildId, {
        onDelete: 'cascade',
      }),

    channelId: text('channel_id').notNull(),

    stickyMessageId: text('sticky_message_id'),

    stickyMessageCount: integer('sticky_message_count').notNull().default(0),

    stickyLastPostedAt: integer('sticky_last_posted_at', {
      mode: 'timestamp_ms',
    }),

    updatedAt: integer('updated_at', {
      mode: 'timestamp_ms',
    })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    primaryKey({
      columns: [table.guildId, table.channelId],
    }),
  ],
);

export type ChannelAutomationState = typeof channelAutomationStates.$inferSelect;

export type NewChannelAutomationState = typeof channelAutomationStates.$inferInsert;
