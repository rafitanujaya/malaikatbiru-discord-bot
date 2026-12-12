import type { ApplicationServices } from '../core/types/application.types.js';
import type { BotModule } from '../core/types/module.types.js';

import { channelCommandData } from './channel-automation/commands/channel.command.js';
import { createChannelAutomationModule } from './channel-automation/channel-automation.module.js';
import { communityCommandData } from './community/commands/community.command.js';
import { serverStatsCommandData } from './community/commands/server-stats.command.js';
import { userInfoCommand } from './community/commands/user-info.command.js';
import { createCommunityModule } from './community/community.module.js';
import { modCommandData } from './moderation/commands/mod.command.js';
import { moderationCommandData } from './moderation/commands/moderation.command.js';
import { createModerationModule } from './moderation/moderation.module.js';
import { monitorCommandData } from './monitoring/commands/monitor.command.js';
import { createMonitoringModule } from './monitoring/monitoring.module.js';
import { pingCommand } from './system/commands/ping.command.js';
import { systemModule } from './system/system.module.js';
import { ticketCommandData } from './ticket/commands/ticket.command.js';
import { createTicketModule } from './ticket/ticket.module.js';
import { voiceCommandData } from './voice/commands/voice.command.js';
import { createVoiceModule } from './voice/voice.module.js';

export function createModules(
  services: ApplicationServices,
): readonly BotModule[] {
  return [
    systemModule,
    createCommunityModule(services),
    createChannelAutomationModule(services),
    createVoiceModule(services),
    createModerationModule(services),
    createTicketModule(services),
    createMonitoringModule(services),
  ];
}

export const commandDefinitions = [
  pingCommand.data,
  communityCommandData,
  userInfoCommand.data,
  serverStatsCommandData,
  channelCommandData,
  voiceCommandData,
  modCommandData,
  moderationCommandData,
  ticketCommandData,
  monitorCommandData,
] as const;