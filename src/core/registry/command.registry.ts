import { Collection } from 'discord.js';

import type { BotCommand } from '../types/command.types.js';

export function createCommandRegistry(): Collection<string, BotCommand> {
  return new Collection<string, BotCommand>();
}

export function registerCommand(
  registry: Collection<string, BotCommand>,
  command: BotCommand,
): void {
  const name = command.data.name;

  if (registry.has(name)) {
    throw new Error(`Duplicate command registered: ${name}`);
  }

  registry.set(name, command);
}
