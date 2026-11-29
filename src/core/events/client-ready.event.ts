import { Events } from 'discord.js';

import type { BotEvent } from '../types/event.types.js';

import { logger } from '../../infrastructure/logger/logger.js';

export const clientReadyEvent: BotEvent<Events.ClientReady> = {
  name: Events.ClientReady,
  once: true,

  execute(client) {
    logger.info(
      {
        botId: client.user.id,
        username: client.user.tag,
        guilds: client.guilds.cache.size,
      },
      'Aoi connected to Discord',
    );
  },
};
