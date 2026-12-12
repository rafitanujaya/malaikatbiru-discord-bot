import { Events } from 'discord.js';

import type { BotEvent } from '../../../core/types/event.types.js';

import type { CommunityService } from '../services/community.service.js';

export function createGuildMemberRemoveEvent(
  service: CommunityService,
): BotEvent<Events.GuildMemberRemove> {
  return {
    name: Events.GuildMemberRemove,

    async execute(member) {
      await service.handleMemberLeave(member);
    },
  };
}
