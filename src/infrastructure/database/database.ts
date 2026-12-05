import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';

import { env } from '../../config/env.js';
import { logger } from '../logger/logger.js';

import * as schema from './schema/index.js';

const databaseLogger = logger.child({
  component: 'database',
});

export function createDatabase(path = env.DATABASE_PATH) {
  const databasePath = path === ':memory:' ? path : resolve(path);

  if (databasePath !== ':memory:') {
    mkdirSync(dirname(databasePath), {
      recursive: true,
    });
  }

  const sqlite = new Database(databasePath);

  try {
    sqlite.pragma('journal_mode = WAL');
    sqlite.pragma('foreign_keys = ON');
    sqlite.pragma('busy_timeout = 5000');
    sqlite.pragma('synchronous = NORMAL');

    const db = drizzle(sqlite, {
      schema,
    });

    databaseLogger.info(
      {
        journalMode: sqlite.pragma('journal_mode', {
          simple: true,
        }),
      },
      'Database connection initialized',
    );

    return {
      db,
      sqlite,

      close(): void {
        if (!sqlite.open) {
          return;
        }

        sqlite.close();

        databaseLogger.info('Database connection closed');
      },
    };
  } catch (error) {
    sqlite.close();

    throw error;
  }
}

export type DatabaseContext = ReturnType<typeof createDatabase>;

export type AppDatabase = DatabaseContext['db'];

export type DatabaseTransaction = Parameters<Parameters<AppDatabase['transaction']>[0]>[0];

export type DatabaseExecutor = AppDatabase | DatabaseTransaction;
