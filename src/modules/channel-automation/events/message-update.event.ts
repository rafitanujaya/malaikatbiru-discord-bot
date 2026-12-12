import { Events } from 'discord.js';

import type { BotEvent } from '../../../core/types/event.types.js';

import type { ChannelAutomationService } from '../services/channel-automation.service.js';

export function createMessageUpdateEvent(
  service: ChannelAutomationService,
): BotEvent<Events.MessageUpdate> {
  return {
    name: Events.MessageUpdate,

    async execute(_oldMessage, newMessage) {
      await service.handleMessageUpdate(newMessage);
    },
  };
}
