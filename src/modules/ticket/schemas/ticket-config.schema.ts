import { z } from 'zod';

import { TICKET_LIMITS } from '../constants/ticket.constants.js';
import { ticketSnowflakeSchema } from './ticket.schema.js';

export const ticketStaffRoleIdsSchema = z
  .array(ticketSnowflakeSchema)
  .max(TICKET_LIMITS.MAX_STAFF_ROLES)
  .refine((roleIds) => new Set(roleIds).size === roleIds.length, {
    message: 'Duplicate staff roles are not allowed',
  })
  .default([]);

export const ticketCategoryConfigSchema = z
  .object({
    enabled: z.boolean().default(true),
    staffRoleIds: ticketStaffRoleIdsSchema,
  })
  .strict();

export const ticketConfigSchema = z
  .object({
    panelChannelId: ticketSnowflakeSchema.nullable().default(null),
    panelMessageId: ticketSnowflakeSchema.nullable().default(null),
    ticketCategoryId: ticketSnowflakeSchema.nullable().default(null),
    logChannelId: ticketSnowflakeSchema.nullable().default(null),

    staffRoleIds: ticketStaffRoleIdsSchema,

    categories: z
      .object({
        general_support: ticketCategoryConfigSchema.prefault({}),
        member_report: ticketCategoryConfigSchema.prefault({}),
        moderation_appeal: ticketCategoryConfigSchema.prefault({}),
        bug_report: ticketCategoryConfigSchema.prefault({}),
        feedback: ticketCategoryConfigSchema.prefault({}),
      })
      .strict()
      .prefault({}),

    maxActiveTicketsPerMember: z
      .number()
      .int()
      .min(1)
      .max(TICKET_LIMITS.MAX_ACTIVE_TICKETS_PER_MEMBER)
      .default(TICKET_LIMITS.DEFAULT_ACTIVE_TICKETS_PER_MEMBER),

    maxActiveTicketsPerGuild: z
      .number()
      .int()
      .min(1)
      .max(TICKET_LIMITS.MAX_ACTIVE_TICKETS_PER_GUILD)
      .default(TICKET_LIMITS.DEFAULT_ACTIVE_TICKETS_PER_GUILD),

    allowMemberClose: z.boolean().default(true),
  })
  .strict()
  .superRefine((config, ctx) => {
    if (config.panelMessageId && !config.panelChannelId) {
      ctx.addIssue({
        code: 'custom',
        path: ['panelChannelId'],
        message: 'Panel channel is required when a panel message exists',
      });
    }

    if (
      config.panelChannelId &&
      config.panelChannelId === config.logChannelId
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['logChannelId'],
        message: 'Panel and logging channels must be different',
      });
    }

    if (
      config.maxActiveTicketsPerMember > config.maxActiveTicketsPerGuild
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxActiveTicketsPerMember'],
        message: 'Member ticket limit cannot exceed guild ticket limit',
      });
    }
  });

export type TicketCategoryConfig = z.infer<
  typeof ticketCategoryConfigSchema
>;

export type TicketConfig = z.infer<typeof ticketConfigSchema>;