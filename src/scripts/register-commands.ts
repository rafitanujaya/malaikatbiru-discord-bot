import { REST, Routes } from 'discord.js';

import { env } from '../config/env.js';

import { createCommandRegistry } from '../core/registry/command.registry.js';
import { logger } from '../infrastructure/logger/logger.js';

async function registerCommands(): Promise<void> {
  const commands = createCommandRegistry();

  const body = commands.map((command) =>
    command.data.toJSON(),
  );

  if (body.length === 0) {
    throw new Error('Refusing to register an empty command list');
  }

  const rest = new REST({
    version: '10',
  }).setToken(env.DISCORD_TOKEN);

  logger.info(
    {
      count: body.length,
      guildId: env.DISCORD_GUILD_ID,
    },
    'Registering guild commands',
  );

  await rest.put(
    Routes.applicationGuildCommands(
      env.DISCORD_CLIENT_ID,
      env.DISCORD_GUILD_ID,
    ),
    { body },
  );

  logger.info(
    { count: body.length },
    'Guild commands registered successfully',
  );
}

registerCommands().catch((error: unknown) => {
  logger.fatal(
    {
      errorName:
        error instanceof Error ? error.name : 'UnknownError',
    },
    'Command registration failed',
  );

  process.exitCode = 1;
});