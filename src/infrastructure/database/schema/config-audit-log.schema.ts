import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { guildConfigs } from './guild-config.schema.js';

export const configAuditLogs = sqliteTable(
  'config_audit_logs',
  {
    id: integer('id').primaryKey({
      autoIncrement: true,
    }),

    guildId: text('guild_id')
      .notNull()
      .references(() => guildConfigs.guildId, {
        onDelete: 'restrict',
      }),

    moduleName: text('module_name'),

    actorId: text('actor_id'),

    source: text('source', {
      enum: ['discord', 'internal', 'system'],
    }).notNull(),

    action: text('action', {
      enum: ['create', 'update', 'delete'],
    }).notNull(),

    oldValue: text('old_value', {
      mode: 'json',
    }).$type<Record<string, unknown>>(),

    newValue: text('new_value', {
      mode: 'json',
    }).$type<Record<string, unknown>>(),

    createdAt: integer('created_at', {
      mode: 'timestamp_ms',
    })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [index('config_audit_logs_guild_created_at_idx').on(table.guildId, table.createdAt)],
);

export type ConfigAuditLog = typeof configAuditLogs.$inferSelect;

export type NewConfigAuditLog = typeof configAuditLogs.$inferInsert;
