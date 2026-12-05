import { fileURLToPath } from 'node:url';

import { migrate } from 'drizzle-orm/better-sqlite3/migrator';

import type { AppDatabase } from './database.js';

import { logger } from '../logger/logger.js';

const migrationLogger = logger.child({
  component: 'database-migration',
});

export function runDatabaseMigrations(
  db: AppDatabase,
): void {
  const migrationsFolder = fileURLToPath(
    new URL('../../../drizzle/', import.meta.url),
  );

  migrationLogger.info(
    'Applying database migrations',
  );

  migrate(db, {
    migrationsFolder,
  });

  migrationLogger.info(
    'Database migrations completed',
  );
}