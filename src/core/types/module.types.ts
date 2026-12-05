import type { ClientEvents } from 'discord.js';

import type { BotCommand } from './command.types.js';
import type { BotEvent } from './event.types.js';

import type { BotComponent, ComponentType } from './component.types.js';

export interface ModuleContext {
  registerCommand(command: BotCommand): void;

  registerEvent<K extends keyof ClientEvents>(event: BotEvent<K>): void;

  registerComponent(component: ModuleComponent): void;
}

export interface BotModule {
  readonly name: string;
  readonly configurable?: boolean;

  register(context: ModuleContext): void;
}

export type ModuleComponent = {
  [K in ComponentType]: BotComponent<K>;
}[ComponentType];
