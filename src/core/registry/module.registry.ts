import type { Client, ClientEvents } from 'discord.js';

import type { BotModule, ModuleContext } from '../types/module.types.js';

import type { BotEvent } from '../types/event.types.js';

import { createCommandRegistry, registerCommand } from './command.registry.js';

import {
  createComponentRegistry,
  registerComponent as registerTypedComponent,
} from './component.registry.js';

import { registerEvent } from '../handlers/event.handler.js';

import { logger } from '../../infrastructure/logger/logger.js';
import type { ExecutionTracker } from '../lifecycle/execution-tracker.js';

const moduleLogger = logger.child({
  component: 'module-registry',
});

export function createModuleRegistry(modules: readonly BotModule[]) {
  const commands = createCommandRegistry();
  const components = createComponentRegistry();

  const moduleNames = new Set<string>();

  const eventRegistrations: Array<(client: Client, tracker: ExecutionTracker) => void> = [];

  const context: ModuleContext = {
    registerCommand(command) {
      registerCommand(commands, command);
    },

    registerEvent<K extends keyof ClientEvents>(event: BotEvent<K>) {
      eventRegistrations.push((client, tracker) => {
        registerEvent(client, event, tracker);
      });
    },

    registerComponent(component) {
      switch (component.type) {
        case 'button':
          registerTypedComponent(components.button, component);
          break;

        case 'select':
          registerTypedComponent(components.select, component);
          break;

        case 'modal':
          registerTypedComponent(components.modal, component);
          break;
      }
    },
  };

  for (const module of modules) {
    if (moduleNames.has(module.name)) {
      throw new Error(`Duplicate module registered: ${module.name}`);
    }

    module.register(context);
    moduleNames.add(module.name);
    moduleLogger.debug({ module: module.name }, 'Module registered');
  }

  return {
    commands,
    components,
    moduleNames,

    registerEvents(client: Client, tracker: ExecutionTracker): void {
      for (const registration of eventRegistrations) {
        registration(client, tracker);
      }
    },
  };
}
