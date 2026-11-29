import type { Client } from 'discord.js';

import { registerEvent } from '../handlers/event.handler.js';

import { clientReadyEvent } from '../events/client-ready.event.js';
import { clientErrorEvent } from '../events/client-error.event.js';

export function registerCoreEvents(
  client: Client,
): void {
  registerEvent(client, clientReadyEvent);
  registerEvent(client, clientErrorEvent);
}