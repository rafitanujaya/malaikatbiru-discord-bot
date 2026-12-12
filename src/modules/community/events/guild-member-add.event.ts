import { Events } from 'discord.js';

import type { BotEvent } from '../../../core/types/event.types.js';

import type { CommunityService } from '../services/community.service.js';

export function createGuildMemberAddEvent(
  service: CommunityService,
): BotEvent<Events.GuildMemberAdd> {
  return {
    name: Events.GuildMemberAdd,

    async execute(member) {
      await service.handleMemberJoin(member);
    },
  };
}
