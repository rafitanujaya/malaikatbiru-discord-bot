import { TICKET_COMPONENT_IDS } from '../constants/ticket.constants.js';
import {
  ticketCategorySchema,
  type TicketCategory,
} from '../schemas/ticket.schema.js';

export function createTicketModalId(category: TicketCategory): string {
  return `${TICKET_COMPONENT_IDS.CREATE_MODAL}:${category}`;
}

export function resolveTicketModalCategory(
  customId: string,
): TicketCategory | undefined {
  const prefix = `${TICKET_COMPONENT_IDS.CREATE_MODAL}:`;

  if (!customId.startsWith(prefix)) {
    return undefined;
  }

  const result = ticketCategorySchema.safeParse(
    customId.slice(prefix.length),
  );

  return result.success ? result.data : undefined;
}