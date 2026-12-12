import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { guildConfigs } from './guild-config.schema.js';

export const voiceChannelStates = sqliteTable(
  'voice_channel_states',
  {
    channelId: text('channel_id').primaryKey().notNull(),

    guildId: text('guild_id')
      .notNull()
      .references(() => guildConfigs.guildId, {
        onDelete: 'cascade',
      }),

    ownerId: text('owner_id').notNull(),

    locked: integer('locked', {
      mode: 'boolean',
    })
      .notNull()
      .default(false),

    emptySince: integer('empty_since', {
      mode: 'timestamp_ms',
    }),

    createdAt: integer('created_at', {
      mode: 'timestamp_ms',
    })
      .notNull()
      .$defaultFn(() => new Date()),

    updatedAt: integer('updated_at', {
      mode: 'timestamp_ms',
    })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    index('voice_channel_states_guild_idx').on(table.guildId),

    index('voice_channel_states_owner_idx').on(table.guildId, table.ownerId),
  ],
);

export type VoiceChannelState = typeof voiceChannelStates.$inferSelect;

export type NewVoiceChannelState = typeof voiceChannelStates.$inferInsert;
