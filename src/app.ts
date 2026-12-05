import { env } from './config/env.js';

import { createDiscordClient } from './core/client/discord.client.js';
import { registerCoreEvents } from './core/registry/event.registry.js';
import { createModuleRegistry } from './core/registry/module.registry.js';
import { ExecutionTracker } from './core/lifecycle/execution-tracker.js';

import type { ApplicationServices } from './core/types/application.types.js';

import { createDatabase } from './infrastructure/database/database.js';
import { runDatabaseMigrations } from './infrastructure/database/migrate.js';
import { logger } from './infrastructure/logger/logger.js';

import { ConfigurationService } from './modules/configurations/services/configuration.service.js'; 
import { modules } from './modules/index.js';

import { serializeError } from './shared/utils/error.utils.js';

export async function bootstrap(): Promise<void> {
  logger.info('Starting Aoi Discord Bot');

  const tracker = new ExecutionTracker();

  const client = createDiscordClient();
  const database = createDatabase();

  let shutdownPromise: Promise<void> | undefined;

  function shutdown(
    reason: string,
    exitCode = 0,
  ): Promise<void> {
    if (shutdownPromise) {
      return shutdownPromise;
    }

    shutdownPromise = performShutdown(
      reason,
      exitCode,
    );

    return shutdownPromise;
  }

  async function performShutdown(
    reason: string,
    exitCode: number,
  ): Promise<void> {
    process.exitCode = exitCode;

    tracker.stopAccepting();

    logger.info(
      {
        reason,
        activeExecutions: tracker.activeCount,
      },
      'Shutdown initiated',
    );

    const timeout = setTimeout(() => {
      logger.fatal(
        'Graceful shutdown deadline exceeded',
      );

      process.exit(1);
    }, 15_000);

    try {
      await tracker.drain();

      logger.info(
        'Active executions drained',
      );

      await client.destroy();

      logger.info(
        'Discord client disconnected',
      );
    } catch (error: unknown) {
      process.exitCode = 1;

      logger.error(
        { error: serializeError(error) },
        'Application shutdown failed',
      );
    } finally {
      try {
        database.close();
      } catch (error: unknown) {
        process.exitCode = 1;

        logger.error(
          { error: serializeError(error) },
          'Database shutdown failed',
        );
      }

      clearTimeout(timeout);

      process.removeListener('SIGINT', onSigint);
      process.removeListener('SIGTERM', onSigterm);

      logger.info(
        { exitCode: process.exitCode },
        'Application shutdown completed',
      );
    }
  }

  function onSigint(): void {
    void shutdown('SIGINT');
  }

  function onSigterm(): void {
    void shutdown('SIGTERM');
  }

  process.on('SIGINT', onSigint);
  process.on('SIGTERM', onSigterm);

  try {
    runDatabaseMigrations(database.db);

    const services: ApplicationServices = {
      configuration: new ConfigurationService(
        database.db,
      ),
    };

    const configurableModules = modules
      .filter((module) => module.configurable)
      .map((module) => module.name);

    services.configuration.initializeGuild(
      env.DISCORD_GUILD_ID,
      configurableModules,
    );

    const guildConfig =
      services.configuration.getGuildConfig(
        env.DISCORD_GUILD_ID,
      );

    logger.info(
      {
        guildId: guildConfig.guildId,
        locale: guildConfig.locale,
        timezone: guildConfig.timezone,
        configurableModules:
          configurableModules.length,
      },
      'Guild configuration initialized',
    );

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

    registerCoreEvents(
      client,
      registry.commands,
      registry.components,
      tracker,
    );

    registry.registerEvents(client, tracker);

    await client.login(env.DISCORD_TOKEN);

    if (shutdownPromise) {
      await shutdownPromise;
    }
  } catch (error: unknown) {
    await shutdown('startup-failure', 1);

    throw error;
  }
}