import { verifyDatabaseBackup } from '../infrastructure/database/backup.js';

import { logger } from '../infrastructure/logger/logger.js';

import { serializeError } from '../shared/utils/error.utils.js';

function verifyBackup(): void {
  const backupPath = process.argv[2];

  if (!backupPath) {
    throw new Error('Usage: db:verify-backup <backup-file>');
  }

  verifyDatabaseBackup(backupPath);

  logger.info('Backup verification completed');
}

try {
  verifyBackup();
} catch (error: unknown) {
  logger.fatal(
    {
      error: serializeError(error),
    },
    'Backup verification failed',
  );

  process.exitCode = 1;
}
