import type { Client, ClientEvents } from 'discord.js';

import type { BotEvent } from '../types/event.types.js';
import type { ExecutionTracker } from '../lifecycle/execution-tracker.js';

import { logger } from '../../infrastructure/logger/logger.js';
import { serializeError } from '../../shared/utils/error.utils.js';

const eventLogger = logger.child({
  component: 'event-handler',
});

export function registerEvent<K extends keyof ClientEvents>(
  client: Client,
  event: BotEvent<K>,
  tracker: ExecutionTracker,
): void {
  const listener = (...args: ClientEvents[K]): void => {
    void tracker
      .run(async () => {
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
      })
      .catch((error: unknown) => {
        eventLogger.error(
          {
            event: event.name,
            error: serializeError(error),
          },
          'Event tracking failed',
        );
      });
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
