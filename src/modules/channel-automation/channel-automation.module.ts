import type { BotModule } from '../../core/types/module.types.js';

import type { ApplicationServices } from '../../core/types/application.types.js';

import { createMessageCreateEvent } from './events/message-create.event.js';

import { createMessageUpdateEvent } from './events/message-update.event.js';

import {
  ChannelManagementService,
  CHANNEL_AUTOMATION_MODULE_NAME,
} from './services/channel-management.service.js';

import { ChannelAutomationService } from './services/channel-automation.service.js';

import { InvalidMessageService } from './services/invalid-message.service.js';

import { AutoThreadService } from './services/auto-thread.service.js';

import { AutoReactionService } from './services/auto-reaction.service.js';

import { StickyMessageService } from './services/sticky-message.service.js';
import { createChannelCommand } from './commands/channel.command.js';

const STICKY_RECOVERY_INTERVAL_MS = 10 * 60 * 1000;

export function createChannelAutomationModule(services: ApplicationServices): BotModule {
  const channelManagementService = new ChannelManagementService(services.configuration);

  const invalidMessageService = new InvalidMessageService(services.tracker);

  const autoThreadService = new AutoThreadService();

  const autoReactionService = new AutoReactionService();

  const stickyMessageService = new StickyMessageService(
    services.client,
    channelManagementService,
    services.database,
  );

  const channelAutomationService = new ChannelAutomationService(
    channelManagementService,
    invalidMessageService,
    autoThreadService,
    autoReactionService,
    stickyMessageService,
  );

  return {
    name: CHANNEL_AUTOMATION_MODULE_NAME,

    configurable: true,

    register(context) {
      services.lifecycle.registerShutdownHook('channel-automation:notification-cleanup', () => {
        invalidMessageService.stop();
      });
      // Channel automation events.
      context.registerEvent(createMessageCreateEvent(channelAutomationService));

      context.registerEvent(createMessageUpdateEvent(channelAutomationService));

      // Scheduled sticky message recovery.
      services.scheduler.register({
        name: 'channel-automation:sticky-recovery',

        intervalMs: STICKY_RECOVERY_INTERVAL_MS,

        runOnStart: true,

        async execute() {
          await stickyMessageService.recover();
        },
      });

      context.registerCommand(createChannelCommand(channelManagementService, stickyMessageService));
    },
  };
}
