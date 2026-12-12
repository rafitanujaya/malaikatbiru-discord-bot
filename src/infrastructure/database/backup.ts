import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { basename, join, resolve } from 'node:path';
import Database from 'better-sqlite3';
import { logger } from '../logger/logger.js';

const backupLogger = logger.child({
  component: 'database-backup',
});

const BACKUP_FILENAME_PATTERN =
  /^aoi-backup-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[a-f0-9-]{36}\.sqlite$/;

export function verifyDatabaseBackup(backupPath: string): void {
  const sqlite = new Database(resolve(backupPath), {
    readonly: true,
    fileMustExist: true,
  });

  try {
    const integrity = sqlite.pragma('integrity_check', {
      simple: true,
    });

    if (integrity !== 'ok') {
      throw new Error('Database integrity check failed');
    }

    const foreignKeyViolations = sqlite.pragma('foreign_key_check');

    if (!Array.isArray(foreignKeyViolations)) {
      throw new Error('Invalid database foreign key check result');
    }

    if (foreignKeyViolations.length > 0) {
      throw new Error('Database foreign key check failed');
    }

    backupLogger.info(
      {
        file: basename(backupPath),
      },
      'Backup integrity verification passed',
    );
  } finally {
    sqlite.close();
  }
}

export async function createDatabaseBackup(
  databasePath: string,
  backupDirectory: string,
): Promise<string> {
  if (databasePath === ':memory:') {
    throw new Error('Cannot back up an in-memory database using a file path');
  }

  const sourcePath = resolve(databasePath);
  const directory = resolve(backupDirectory);

  mkdirSync(directory, {
    recursive: true,
    mode: 0o700,
  });

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

  const filename = `aoi-backup-${timestamp}-${randomUUID()}.sqlite`;

  const destination = join(directory, filename);

  const temporaryDirectory = mkdtempSync(join(directory, '.aoi-backup-'));

  const temporaryPath = join(temporaryDirectory, 'backup.sqlite');

  try {
    const sqlite = new Database(sourcePath, {
      readonly: true,
      fileMustExist: true,
    });

    try {
      backupLogger.info({ file: filename }, 'Database backup started');

      await sqlite.backup(temporaryPath);
    } finally {
      sqlite.close();
    }

    chmodSync(temporaryPath, 0o600);

    verifyDatabaseBackup(temporaryPath);

    renameSync(temporaryPath, destination);

    backupLogger.info(
      {
        file: filename,
        sizeBytes: statSync(destination).size,
      },
      'Database backup completed',
    );

    return destination;
  } finally {
    rmSync(temporaryDirectory, {
      recursive: true,
      force: true,
    });
  }
}

export function pruneDatabaseBackups(backupDirectory: string, retention: number): void {
  if (!Number.isSafeInteger(retention) || retention < 1) {
    throw new Error('Invalid backup retention value');
  }

  const directory = resolve(backupDirectory);

  const backups = readdirSync(directory, {
    withFileTypes: true,
  })
    .filter((entry) => entry.isFile() && BACKUP_FILENAME_PATTERN.test(entry.name))
    .map((entry) => entry.name)
    .sort()
    .reverse();

  const expiredBackups = backups.slice(retention);

  for (const filename of expiredBackups) {
    unlinkSync(join(directory, filename));

    backupLogger.info({ file: filename }, 'Expired database backup removed');
  }
}