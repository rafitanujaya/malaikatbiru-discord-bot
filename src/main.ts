import { bootstrap } from './app.js';
import { logger } from './infrastructure/logger/logger.js';

bootstrap().catch((error: unknown) => {
  logger.fatal(
    {
      errorName: error instanceof Error ? error.name : 'UnknownError',
    },
    'Application startup failed',
  );

  process.exitCode = 1;
});
