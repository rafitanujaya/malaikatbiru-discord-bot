import { Events, type Message } from 'discord.js';

import type { AntiPhishingService } from '../services/anti-phishing.service.js';
import type { AntiSpamService } from '../services/anti-spam.service.js';

export function createModerationMessageCreateEvent(
  antiSpam: AntiSpamService,
  antiPhishing: AntiPhishingService,
) {
  return {
    name: Events.MessageCreate as const,

    async execute(message: Message): Promise<void> {
      const results = await Promise.allSettled([
        antiSpam.handleMessage(message),
        antiPhishing.handleMessage(message),
      ]);

      const errors = results.flatMap((result) =>
        result.status === 'rejected' ? [result.reason] : [],
      );

      if (errors.length > 0) {
        throw new AggregateError(
          errors,
          'Moderation message processing failed',
        );
      }
    },
  };
}