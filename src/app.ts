import { Events } from 'discord.js';
import { createCommandRegistry } from './core/registry/command.registry.js';

import { env } from './config/env.js';
import { createDiscordClient } from './core/client/discord.client.js';
import { logger } from './infrastructure/logger/logger.js';
import { registerCoreEvents } from './core/registry/event.registry.js';
import { createComponentRegistry } from './core/registry/component.registry.js';

export async function bootstrap(): Promise<void> {
  const client = createDiscordClient();
  const commands = createCommandRegistry();
  const components = createComponentRegistry();

  let isShuttingDown = false;

  async function shutdown(signal: NodeJS.Signals): Promise<void> {
    if (isShuttingDown) {
      return;
    }

    isShuttingDown = true;

    logger.info({ signal }, 'Shutdown initiated');

    try {
      await client.destroy();

      logger.info('Discord client disconnected');

      process.exitCode = 0;
    } catch {
      logger.error('Application shutdown failed');

      process.exitCode = 1;
    }
  }

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });

  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  registerCoreEvents(client, commands, components);

  logger.info('Starting Aoi Discord Bot');

  try {
    await client.login(env.DISCORD_TOKEN);
  } catch (error) {
    await client.destroy();

    throw error;
  }
}
