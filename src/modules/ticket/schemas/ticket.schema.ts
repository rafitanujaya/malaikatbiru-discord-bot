import { z } from 'zod';

import {
  TICKET_ACTIONS,
  TICKET_CATEGORIES,
  TICKET_LIMITS,
  TICKET_PROVISIONING_STATUSES,
  TICKET_STATUSES,
} from '../constants/ticket.constants.js';

export const ticketSnowflakeSchema = z
  .string()
  .regex(/^\d{17,20}$/u, 'Invalid Discord snowflake');

export const ticketIdSchema = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

export const ticketCategorySchema = z.enum(TICKET_CATEGORIES);
export const ticketStatusSchema = z.enum(TICKET_STATUSES);
export const ticketActionSchema = z.enum(TICKET_ACTIONS);

export const ticketProvisioningStatusSchema = z.enum(
  TICKET_PROVISIONING_STATUSES,
);

export const ticketSubjectSchema = z
  .string()
  .trim()
  .min(TICKET_LIMITS.MIN_SUBJECT_LENGTH)
  .max(TICKET_LIMITS.MAX_SUBJECT_LENGTH);

export const ticketDescriptionSchema = z
  .string()
  .trim()
  .min(TICKET_LIMITS.MIN_DESCRIPTION_LENGTH)
  .max(TICKET_LIMITS.MAX_DESCRIPTION_LENGTH);

export const ticketCreateInputSchema = z
  .object({
    guildId: ticketSnowflakeSchema,
    ownerId: ticketSnowflakeSchema,
    category: ticketCategorySchema,
    subject: ticketSubjectSchema,
    description: ticketDescriptionSchema,
  })
  .strict();

export const ticketActionInputSchema = z
  .object({
    guildId: ticketSnowflakeSchema,
    ticketId: ticketIdSchema,
    actorId: ticketSnowflakeSchema,
    action: ticketActionSchema,
  })
  .strict();

export type TicketCategory = z.infer<typeof ticketCategorySchema>;
export type TicketStatus = z.infer<typeof ticketStatusSchema>;
export type TicketAction = z.infer<typeof ticketActionSchema>;
export type TicketCreateInput = z.infer<typeof ticketCreateInputSchema>;
export type TicketActionInput = z.infer<typeof ticketActionInputSchema>;

export type TicketProvisioningStatus = z.infer<
  typeof ticketProvisioningStatusSchema
>;