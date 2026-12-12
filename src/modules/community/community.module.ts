import type { BotModule } from '../../core/types/module.types.js';

import type { ApplicationServices } from '../../core/types/application.types.js';

import { createCommunityCommand } from './commands/community.command.js';

import { userInfoCommand } from './commands/user-info.command.js';

import { createServerStatsCommand } from './commands/server-stats.command.js';

import { createGuildMemberAddEvent } from './events/guild-member-add.event.js';

import { createGuildMemberRemoveEvent } from './events/guild-member-remove.event.js';

import { CommunityService } from './services/community.service.js';

import { ServerStatsService } from './services/server-stats.service.js';

import { ServerStatsManagementService } from './services/server-stats-management.service.js';

const SERVER_STATS_INTERVAL_MS = 10 * 60 * 1000;

export function createCommunityModule(services: ApplicationServices): BotModule {
  const communityService = new CommunityService(services.configuration);

  const serverStatsService = new ServerStatsService(services.client, services.configuration);

  const serverStatsManagementService = new ServerStatsManagementService(services.configuration);

  return {
    name: 'community',

    configurable: true,

    register(context) {
      // Community management
      context.registerCommand(createCommunityCommand(services.configuration));

      // Member information
      context.registerCommand(userInfoCommand);

      // Server statistics management
      context.registerCommand(createServerStatsCommand(serverStatsManagementService));

      // Community events
      context.registerEvent(createGuildMemberAddEvent(communityService));

      context.registerEvent(createGuildMemberRemoveEvent(communityService));

      // Scheduled server statistics
      services.scheduler.register({
        name: 'community:server-stats',

        intervalMs: SERVER_STATS_INTERVAL_MS,

        runOnStart: true,

        async execute() {
          await serverStatsService.update();
        },
      });
    },
  };
}
