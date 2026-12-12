
import {
  index,
  integer,
  sqliteTable,
  text,
  type AnySQLiteColumn,
} from 'drizzle-orm/sqlite-core';

import { guildConfigs } from './guild-config.schema.js';

export const moderationCases = sqliteTable(
  'moderation_cases',
  {
    id: integer('id')
      .primaryKey({
        autoIncrement: true,
      }),

    guildId: text('guild_id')
      .notNull()
      .references(() => guildConfigs.guildId, {
        onDelete: 'restrict',
      }),

    targetId: text('target_id')
      .notNull(),

    moderatorId: text('moderator_id'),

    action: text('action', {
      enum: [
        'warn',
        'timeout',
        'untimeout',
        'kick',
        'ban',
        'unban',
      ],
    }).notNull(),

    source: text('source', {
      enum: [
        'manual',
        'automatic',
        'automod',
      ],
    }).notNull(),

    reason: text('reason')
      .notNull(),

    status: text('status', {
      enum: [
        'pending',
        'completed',
        'failed',
        'unknown',
      ],
    })
      .notNull()
      .default('pending'),

    durationMs: integer('duration_ms'),

    expiresAt: integer('expires_at', {
      mode: 'timestamp_ms',
    }),

    relatedCaseId: integer('related_case_id')
      .references(
        (): AnySQLiteColumn => moderationCases.id,
        {
          onDelete: 'restrict',
        },
      ),

    errorCode: text('error_code'),

    completedAt: integer('completed_at', {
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
    index('moderation_cases_guild_idx')
      .on(table.guildId, table.id),

    index('moderation_cases_target_idx')
      .on(
        table.guildId,
        table.targetId,
        table.id,
      ),

    index('moderation_cases_status_idx')
      .on(
        table.guildId,
        table.status,
        table.createdAt,
      ),

    index('moderation_cases_moderator_idx')
      .on(
        table.guildId,
        table.moderatorId,
      ),

    index('moderation_cases_related_idx')
      .on(table.relatedCaseId),
  ],
);

export type ModerationCase =
  typeof moderationCases.$inferSelect;

export type NewModerationCase =
  typeof moderationCases.$inferInsert;
