import { Events } from 'discord.js';

import type { BotEvent } from '../../../core/types/event.types.js';

import type { ChannelAutomationService } from '../services/channel-automation.service.js';

export function createMessageCreateEvent(
  service: ChannelAutomationService,
): BotEvent<Events.MessageCreate> {
  return {
    name: Events.MessageCreate,

    async execute(message) {
      await service.handleMessageCreate(message);
    },
  };
}
