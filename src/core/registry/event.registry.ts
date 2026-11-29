import type { Client, Collection } from 'discord.js';

import { registerEvent } from '../handlers/event.handler.js';

import { clientReadyEvent } from '../events/client-ready.event.js';
import { clientErrorEvent } from '../events/client-error.event.js';
import type { ComponentRegistry } from '../types/component.types.js';
import type { BotCommand } from '../types/command.types.js';
import { createInteractionEvent } from '../handlers/interaction-create.event.js';

export function registerCoreEvents(
  client: Client,
  commands: Collection<string, BotCommand>,
  components: ComponentRegistry,
): void {
  registerEvent(client, clientReadyEvent);
  registerEvent(client, clientErrorEvent);

  registerEvent(
    client,
    createInteractionEvent(commands, components),
  );
}