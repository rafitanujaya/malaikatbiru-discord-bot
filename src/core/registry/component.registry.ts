import type {
  BotComponent,
  ComponentRegistry,
  ComponentType,
} from '../types/component.types.js';

import { pingButton } from '../components/ping.button.js';

export function registerComponent<K extends ComponentType>(
  registry: Map<string, BotComponent<K>>,
  component: BotComponent<K>,
): void {
  if (registry.has(component.customId)) {
    throw new Error(
      `Duplicate component: ${component.customId}`,
    );
  }

  registry.set(component.customId, component);
}

export function createComponentRegistry(): ComponentRegistry {
  const registry: ComponentRegistry = {
    button: new Map(),
    select: new Map(),
    modal: new Map(),
  };

  registerComponent(registry.button, pingButton);

  return registry;
}