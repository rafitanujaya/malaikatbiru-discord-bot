import { env } from './config/env.js';
import { createDiscordClient } from './core/client/discord.client.js';
import { logger } from './infrastructure/logger/logger.js';

import { createModuleRegistry } from './core/registry/module.registry.js';

import { modules } from './modules/index.js';
import { registerCoreEvents } from './core/registry/event.registry.js';

export async function bootstrap(): Promise<void> {
  const client = createDiscordClient();
  const registry = createModuleRegistry(modules);

  logger.info(
    {
      modules: registry.moduleNames.size,
      commands: registry.commands.size,
      buttons: registry.components.button.size,
      selects: registry.components.select.size,
      modals: registry.components.modal.size,
    },
    'Module registry initialized',
  );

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

  registerCoreEvents(client, registry.commands, registry.components);

  registry.registerEvents(client);

  logger.info('Starting Aoi Discord Bot');

  try {
    await client.login(env.DISCORD_TOKEN);
  } catch (error) {
    await client.destroy();

    throw error;
  }
}
