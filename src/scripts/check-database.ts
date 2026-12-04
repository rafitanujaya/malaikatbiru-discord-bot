import { sql } from 'drizzle-orm';

import { createDatabase } from '../infrastructure/database/schema/database.js';
import { logger } from '../infrastructure/logger/logger.js';
import { serializeError } from '../shared/utils/error.utils.js';

function checkDatabase(): void {
  const database = createDatabase();

  try {
    const result = database.db.get<{
      version: string;
    }>(
      sql`SELECT sqlite_version() AS version`,
    );

    logger.info(
      {
        sqliteVersion: result?.version,
        journalMode: database.sqlite.pragma(
          'journal_mode',
          { simple: true },
        ),
        foreignKeys: database.sqlite.pragma(
          'foreign_keys',
          { simple: true },
        ),
        busyTimeout: database.sqlite.pragma(
          'busy_timeout',
          { simple: true },
        ),
        synchronous: database.sqlite.pragma(
          'synchronous',
          { simple: true },
        ),
      },
      'Database health check passed',
    );
  } finally {
    database.close();
  }
}

try {
  checkDatabase();
} catch (error: unknown) {
  logger.fatal(
    {
      error: serializeError(error),
    },
    'Database health check failed',
  );

  process.exitCode = 1;
}