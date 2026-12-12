import type { TicketCategory } from '../schemas/ticket.schema.js';

export type TicketConfigurationActor = {
  readonly actorId: string | null;
  readonly source: 'discord' | 'internal' | 'system';
};

export type TicketCreationSession = {
  readonly guildId: string;
  readonly userId: string;
  readonly category: TicketCategory;
  readonly nonce: string;
  readonly expiresAt: number;
};