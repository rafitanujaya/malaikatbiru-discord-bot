import { createHash } from 'node:crypto';

import type { AntiSpamConfig } from '../schemas/moderation-config.schema.js';

type MessageRecord = {
  readonly id: string;
  readonly fingerprint: string | null;
  readonly timestamp: number;
};

type MemberSpamState = {
  messages: MessageRecord[];
  cooldownUntil: number;
  updatedAt: number;
};

export type SpamDetectionResult =
  | {
      readonly detected: false;
    }
  | {
      readonly detected: true;
      readonly type: 'rate' | 'duplicate';
      readonly count: number;
      readonly windowSeconds: number;
    };

const MAX_TRACKED_MEMBERS = 10_000;
const MAX_MESSAGES_PER_MEMBER = 256;
const STATE_RETENTION_MS = 120_000;

export class AntiSpamDetector {
  private readonly states = new Map<string, MemberSpamState>();

  detect(
    key: string,
    messageId: string,
    content: string,
    config: AntiSpamConfig,
    now = Date.now(),
  ): SpamDetectionResult {
    if (!config.enabled) {
      return { detected: false };
    }

    const state = this.getOrCreateState(key, now);

    if (!state) {
      return { detected: false };
    }

    const retentionMs =
      Math.max(config.windowSeconds, config.duplicateWindowSeconds) * 1000;

    state.messages = state.messages.filter(
      (message) => message.timestamp > now - retentionMs,
    );

    if (state.messages.some((message) => message.id === messageId)) {
      return { detected: false };
    }

    state.updatedAt = now;

    const fingerprint = this.createFingerprint(content);

    state.messages.push({
      id: messageId,
      fingerprint,
      timestamp: now,
    });

    if (state.messages.length > MAX_MESSAGES_PER_MEMBER) {
      state.messages.splice(
        0,
        state.messages.length - MAX_MESSAGES_PER_MEMBER,
      );
    }

    if (state.cooldownUntil > now) {
      return { detected: false };
    }

    const rateCount = state.messages.filter(
      (message) => message.timestamp > now - config.windowSeconds * 1000,
    ).length;

    if (rateCount >= config.messageThreshold) {
      state.cooldownUntil = now + config.cooldownSeconds * 1000;

      return {
        detected: true,
        type: 'rate',
        count: rateCount,
        windowSeconds: config.windowSeconds,
      };
    }

    if (fingerprint !== null) {
      const duplicateCount = state.messages.filter(
        (message) =>
          message.fingerprint === fingerprint &&
          message.timestamp > now - config.duplicateWindowSeconds * 1000,
      ).length;

      if (duplicateCount >= config.duplicateMessageThreshold) {
        state.cooldownUntil = now + config.cooldownSeconds * 1000;

        return {
          detected: true,
          type: 'duplicate',
          count: duplicateCount,
          windowSeconds: config.duplicateWindowSeconds,
        };
      }
    }

    return { detected: false };
  }

  prune(now = Date.now()): void {
    for (const [key, state] of this.states) {
      const inactive = now - state.updatedAt >= STATE_RETENTION_MS;
      const cooldownExpired = state.cooldownUntil <= now;

      if (inactive && cooldownExpired) {
        this.states.delete(key);
      }
    }
  }

  clear(): void {
    this.states.clear();
  }

  get size(): number {
    return this.states.size;
  }

  private getOrCreateState(
    key: string,
    now: number,
  ): MemberSpamState | undefined {
    const existing = this.states.get(key);

    if (existing) {
      return existing;
    }

    if (this.states.size >= MAX_TRACKED_MEMBERS) {
      this.prune(now);

      if (this.states.size >= MAX_TRACKED_MEMBERS) {
        return undefined;
      }
    }

    const state: MemberSpamState = {
      messages: [],
      cooldownUntil: 0,
      updatedAt: now,
    };

    this.states.set(key, state);

    return state;
  }

  private createFingerprint(content: string): string | null {
    const normalized = content
      .normalize('NFKC')
      .toLowerCase()
      .replace(/\s+/gu, ' ')
      .trim();

    if (!normalized) {
      return null;
    }

    return createHash('sha256').update(normalized).digest('hex');
  }
}

export type AutomaticModerationInput = {
  readonly targetId: string;
  readonly channelId: string;
  readonly parentChannelId?: string;
  readonly feature: 'antiSpam' | 'antiPhishing';
  readonly reason: string;
};