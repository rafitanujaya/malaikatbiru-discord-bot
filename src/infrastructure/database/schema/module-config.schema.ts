import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { guildConfigs } from './guild-config.schema.js';

export const moduleConfigs = sqliteTable(
  'module_configs',
  {
    guildId: text('guild_id')
      .notNull()
      .references(() => guildConfigs.guildId, {
        onDelete: 'cascade',
      }),

    moduleName: text('module_name').notNull(),

    enabled: integer('enabled', {
      mode: 'boolean',
    })
      .notNull()
      .default(false),

    config: text('config', {
      mode: 'json',
    })
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),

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
    primaryKey({
      columns: [table.guildId, table.moduleName],
    }),
  ],
);

export type ModuleConfig = typeof moduleConfigs.$inferSelect;

export type NewModuleConfig = typeof moduleConfigs.$inferInsert;
