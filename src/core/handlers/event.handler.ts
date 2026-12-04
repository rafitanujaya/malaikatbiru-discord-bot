import type { Client, ClientEvents } from 'discord.js';

import type { BotEvent } from '../types/event.types.js';

import { logger } from '../../infrastructure/logger/logger.js';
import { serializeError } from '../../shared/utils/error.utils.js';

const eventLogger = logger.child({
  component: 'event-handler',
});

export function registerEvent<K extends keyof ClientEvents>(
  client: Client,
  event: BotEvent<K>,
): void {
  const listener = async (...args: ClientEvents[K]): Promise<void> => {
    try {
      await event.execute(...args);
    } catch (error: unknown) {
      eventLogger.error(
        {
          event: event.name,
          error: serializeError(error),
        },
        'Event execution failed',
      );
    }
  };

  if (event.once) {
    client.once(event.name, listener);
  } else {
    client.on(event.name, listener);
  }

  eventLogger.debug(
    {
      event: event.name,
      once: event.once ?? false,
    },
    'Event registered',
  );
}
