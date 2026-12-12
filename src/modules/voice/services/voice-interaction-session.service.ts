import { logger } from '../../../infrastructure/logger/logger.js';

import { AppError } from '../../../shared/errors/app.error.js';

export type VoiceInteractionAction = 'rename' | 'limit' | 'transfer';

type VoiceInteractionSession = {
  readonly guildId: string;
  readonly memberId: string;
  readonly channelId: string;
  readonly action: VoiceInteractionAction;
  readonly expiresAt: number;
};

const SESSION_TTL_MS = 5 * 60 * 1000;

export class VoiceInteractionSessionService {
  private readonly logger = logger.child({
    module: 'voice',
    feature: 'interaction-session',
  });

  private readonly sessions = new Map<string, VoiceInteractionSession>();

  create(
    guildId: string,
    memberId: string,
    channelId: string,
    action: VoiceInteractionAction,
  ): void {
    this.pruneExpired();

    const key = this.createKey(guildId, memberId, action);

    // Prevent overlapping prompts with the same static ID.
    if (this.sessions.has(key)) {
      throw new AppError({
        code: 'VOICE_SESSION_ALREADY_EXISTS',
        category: 'CONFLICT',
        message: 'Voice interaction session already exists',
        userMessage: 'You already have an active prompt. Complete it or wait for it to expire.',
      });
    }

    this.sessions.set(key, {
      guildId,
      memberId,
      channelId,
      action,
      expiresAt: Date.now() + SESSION_TTL_MS,
    });
  }

  consume(
    guildId: string,
    memberId: string,
    action: VoiceInteractionAction,
  ): VoiceInteractionSession {
    const key = this.createKey(guildId, memberId, action);

    const session = this.sessions.get(key);

    this.sessions.delete(key);

    if (!session || session.expiresAt <= Date.now()) {
      throw new AppError({
        code: 'VOICE_SESSION_EXPIRED',
        category: 'VALIDATION',
        message: 'Voice interaction session is missing or expired',
        userMessage: 'Your session has expired. Please open the control panel again.',
      });
    }

    return session;
  }

  discard(guildId: string, memberId: string, action: VoiceInteractionAction): void {
    this.sessions.delete(this.createKey(guildId, memberId, action));
  }

  pruneExpired(): void {
    const now = Date.now();

    for (const [key, session] of this.sessions) {
      if (session.expiresAt <= now) {
        this.sessions.delete(key);
      }
    }
  }

  stop(): void {
    const sessionCount = this.sessions.size;

    this.sessions.clear();

    this.logger.debug({ sessionCount }, 'Voice interaction sessions cleared');
  }

  private createKey(guildId: string, memberId: string, action: VoiceInteractionAction): string {
    return `${guildId}:${memberId}:${action}`;
  }
}
