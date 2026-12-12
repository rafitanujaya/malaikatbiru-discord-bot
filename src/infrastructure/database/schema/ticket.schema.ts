import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

import {
  TICKET_CATEGORIES,
  TICKET_PROVISIONING_STATUSES,
  TICKET_STATUSES,
} from '../../../modules/ticket/constants/ticket.constants.js';
import { guildConfigs } from './guild-config.schema.js';

export const tickets = sqliteTable(
  'tickets',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),

    guildId: text('guild_id')
      .notNull()
      .references(() => guildConfigs.guildId, {
        onDelete: 'restrict',
      }),

    channelId: text('channel_id'),

    ownerId: text('owner_id').notNull(),

    category: text('category', {
      enum: TICKET_CATEGORIES,
    }).notNull(),

    subject: text('subject').notNull(),

    description: text('description').notNull(),

    status: text('status', {
      enum: TICKET_STATUSES,
    })
      .notNull()
      .default('open'),

    provisioningStatus: text('provisioning_status', {
      enum: TICKET_PROVISIONING_STATUSES,
    })
      .notNull()
      .default('pending'),

    claimedBy: text('claimed_by'),

    closedBy: text('closed_by'),

    errorCode: text('error_code'),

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

    closedAt: integer('closed_at', {
      mode: 'timestamp_ms',
    }),
  },
  (table) => [
    uniqueIndex('tickets_channel_id_idx').on(table.channelId),

    index('tickets_guild_status_idx').on(
      table.guildId,
      table.status,
    ),

    index('tickets_guild_owner_idx').on(
      table.guildId,
      table.ownerId,
      table.status,
    ),

    index('tickets_provisioning_status_idx').on(
      table.guildId,
      table.provisioningStatus,
    ),
  ],
);

export type Ticket = typeof tickets.$inferSelect;
export type NewTicket = typeof tickets.$inferInsert;