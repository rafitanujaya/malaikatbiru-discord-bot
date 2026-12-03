import { bootstrap } from './app.js';
import { logger } from './infrastructure/logger/logger.js';
import { serializeError } from './shared/utils/error.utils.js';

process.on(
  'uncaughtExceptionMonitor',
  (error, origin) => {
    logger.fatal(
      {
        origin,
        error: serializeError(error),
      },
      'Fatal process error detected',
    );
  },
);

process.on(
  'uncaughtExceptionMonitor',
  (error, origin) => {
    logger.fatal(
      {
        origin,
        error: serializeError(error),
      },
      'Fatal process error detected',
    );
  },
);

bootstrap().catch((error: unknown) => {
  logger.fatal(
    {
      error: serializeError(error),
    },
    'Application startup failed',
  );


  process.exitCode = 1;
});
