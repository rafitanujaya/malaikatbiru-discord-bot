import { randomUUID } from 'node:crypto';
import { TICKET_LIMITS } from '../constants/ticket.constants.js';
import type { TicketCategory } from '../schemas/ticket.schema.js';
import type { TicketCreationSession } from '../types/ticket.types.js';

const MAX_SESSIONS = 1000;

export class TicketSessionService {
  private readonly sessions = new Map<string, TicketCreationSession>();

  create(
    guildId: string,
    userId: string,
    category: TicketCategory,
    now = Date.now(),
  ): TicketCreationSession | undefined {
    const key = this.createKey(guildId, userId);

    if (!this.sessions.has(key) && this.sessions.size >= MAX_SESSIONS) {
      this.prune(now);

      if (this.sessions.size >= MAX_SESSIONS) {
        return undefined;
      }
    }

    const session: TicketCreationSession = {
      guildId,
      userId,
      category,
      nonce: randomUUID(),
      expiresAt: now + TICKET_LIMITS.SESSION_TTL_MS,
    };

    this.sessions.set(key, session);

    return session;
  }

  consume(
    guildId: string,
    userId: string,
    category: TicketCategory,
    now = Date.now(),
  ): TicketCreationSession | undefined {
    const key = this.createKey(guildId, userId);
    const session = this.sessions.get(key);

    if (!session) {
      return undefined;
    }

    if (session.expiresAt <= now) {
      this.sessions.delete(key);

      return undefined;
    }

    if (session.category !== category) {
      return undefined;
    }

    this.sessions.delete(key);

    return session;
  }

  prune(now = Date.now()): void {
    for (const [key, session] of this.sessions) {
      if (session.expiresAt <= now) {
        this.sessions.delete(key);
      }
    }
  }

  clear(): void {
    this.sessions.clear();
  }

  get size(): number {
    return this.sessions.size;
  }

  private createKey(guildId: string, userId: string): string {
    return `${guildId}:${userId}`;
  }
}