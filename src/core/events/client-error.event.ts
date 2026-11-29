import { Events } from 'discord.js';

import type { BotEvent } from '../types/event.types.js';

import { logger } from '../../infrastructure/logger/logger.js';

export const clientErrorEvent: BotEvent<
  Events.Error
> = {
  name: Events.Error,

  execute(error) {
    logger.error(
      {
        errorName: error.name,
      },
      'Discord client error',
    );
  },
};