import pino from 'pino';

import { env } from '../../config/env.js';

export const logger = pino({
  name: 'aoi-discord-bot',
  level: env.LOG_LEVEL,

  base: {
    service: 'aoi-discord-bot',
    environment: env.NODE_ENV,
    pid: process.pid,
  },

  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: [
      'token',
      'password',
      'authorization',
      'DISCORD_TOKEN',
      '*.token',
      '*.password',
      '*.authorization',
      'req.headers.authorization',
    ],
    censor: '[REDACTED]',
  },
  transport:
    env.NODE_ENV === 'development'
      ? {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:standard',
            ignore: 'pid,hostname',
          },
        }
      : undefined,
});
