import { env } from '../config/env.js';

import { createDatabaseBackup, pruneDatabaseBackups } from '../infrastructure/database/backup.js';

import { logger } from '../infrastructure/logger/logger.js';

import { serializeError } from '../shared/utils/error.utils.js';

async function backupDatabase(): Promise<void> {
  const backupPath = await createDatabaseBackup(env.DATABASE_PATH, env.DATABASE_BACKUP_PATH);

  logger.info({ backupPath }, 'Database backup available');

  pruneDatabaseBackups(env.DATABASE_BACKUP_PATH, env.DATABASE_BACKUP_RETENTION);
}

backupDatabase().catch((error: unknown) => {
  logger.fatal(
    {
      error: serializeError(error),
    },
    'Database backup failed',
  );

  process.exitCode = 1;
});
