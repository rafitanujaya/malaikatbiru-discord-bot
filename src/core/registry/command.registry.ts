import { Collection } from 'discord.js';

import type { BotCommand } from '../types/command.types.js';

import { pingCommand } from '../commands/ping.command.js';

export function createCommandRegistry(): Collection<string, BotCommand> {
  const commands = new Collection<string, BotCommand>();

  const definitions: BotCommand[] = [
    pingCommand,
  ];

  for (const command of definitions) {
    const name = command.data.name;

    if (commands.has(name)) {
      throw new Error(`Duplicate command registered: ${name}`);
    }

    commands.set(name, command);
  }

  return commands;
}