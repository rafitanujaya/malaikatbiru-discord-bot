import type { Client, Collection } from 'discord.js';

import { registerEvent } from '../handlers/event.handler.js';

import { clientReadyEvent } from '../events/client-ready.event.js';
import { clientErrorEvent } from '../events/client-error.event.js';
import type { ComponentRegistry } from '../types/component.types.js';
import type { BotCommand } from '../types/command.types.js';
import { createInteractionEvent } from '../handlers/interaction-create.event.js';
import type { ExecutionTracker } from '../lifecycle/execution-tracker.js';

export function registerCoreEvents(
  client: Client,
  commands: Collection<string, BotCommand>,
  components: ComponentRegistry,
  tracker: ExecutionTracker,
): void {
  registerEvent(client, clientReadyEvent, tracker);

  registerEvent(client, clientErrorEvent, tracker);

  registerEvent(client, createInteractionEvent(commands, components), tracker);
}
