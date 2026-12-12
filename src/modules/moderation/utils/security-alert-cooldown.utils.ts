import { ANTI_PHISHING_LIMITS } from '../constants/anti-phishing.constants.js';

export class SecurityAlertCooldown {
  private readonly entries = new Map<string, number>();

  constructor(
    private readonly cooldownMs: number =
      ANTI_PHISHING_LIMITS.ALERT_COOLDOWN_MS,
    private readonly maxEntries: number =
      ANTI_PHISHING_LIMITS.MAX_COOLDOWN_ENTRIES,
  ) {
    if (!Number.isSafeInteger(cooldownMs) || cooldownMs < 1) {
      throw new Error('Invalid security alert cooldown');
    }

    if (!Number.isSafeInteger(maxEntries) || maxEntries < 1) {
      throw new Error('Invalid security alert capacity');
    }
  }

  acquire(key: string, now = Date.now()): boolean {
    const expiresAt = this.entries.get(key);

    if (expiresAt !== undefined && expiresAt > now) {
      return false;
    }

    this.entries.delete(key);

    if (this.entries.size >= this.maxEntries) {
      this.prune(now);

      if (this.entries.size >= this.maxEntries) {
        return false;
      }
    }

    this.entries.set(key, now + this.cooldownMs);

    return true;
  }

  prune(now = Date.now()): void {
    for (const [key, expiresAt] of this.entries) {
      if (expiresAt <= now) {
        this.entries.delete(key);
      }
    }
  }

  clear(): void {
    this.entries.clear();
  }

  get size(): number {
    return this.entries.size;
  }
}