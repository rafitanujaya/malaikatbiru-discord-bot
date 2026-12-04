import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const guildConfigs = sqliteTable('guild_configs', {
  guildId: text('guild_id').primaryKey().notNull(),

  locale: text('locale').notNull().default('en-US'),

  timezone: text('timezone').notNull().default('Asia/Jakarta'),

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
});

export type GuildConfig = typeof guildConfigs.$inferSelect;

export type NewGuildConfig = typeof guildConfigs.$inferInsert;
