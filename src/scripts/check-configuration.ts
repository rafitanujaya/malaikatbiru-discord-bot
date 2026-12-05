import assert from 'node:assert/strict';

import { migrate } from 'drizzle-orm/better-sqlite3/migrator';

import { createDatabase } from '../infrastructure/database/database.js';
import { logger } from '../infrastructure/logger/logger.js';

import { ConfigurationService } from '../modules/configurations/services/configuration.service.js';

import { ConfigAuditLogRepository } from '../modules/configurations/repositories/config-audit-log.repository.js';

import type { ConfigurationActor } from '../modules/configurations/types/configuration.types.js';

import { AppError } from '../shared/errors/app.error.js';
import { serializeError } from '../shared/utils/error.utils.js';

function checkConfiguration(): void {
  const database = createDatabase(':memory:');

  try {
    migrate(database.db, {
      migrationsFolder: './drizzle',
    });

    const service = new ConfigurationService(database.db);

    const auditRepository = new ConfigAuditLogRepository(database.db);

    const guildId = '123456789012345678';

    const actor: ConfigurationActor = {
      actorId: null,
      source: 'system',
    };

    // Initialization
    service.initializeGuild(guildId, ['voice', 'community']);

    assert.equal(service.getGuildConfig(guildId).locale, 'en-US');

    assert.equal(service.getModuleConfigs(guildId).length, 2);

    logger.info('Configuration initialization passed');

    // Guild configuration update
    service.updateGuildConfig(guildId, { locale: 'id-ID' }, actor);

    assert.equal(service.getGuildConfig(guildId).locale, 'id-ID');

    logger.info('Guild configuration update passed');

    // Module enable
    service.setModuleEnabled(guildId, 'voice', true, actor);

    assert.equal(service.isModuleEnabled(guildId, 'voice'), true);

    logger.info('Module enable passed');

    // Module configuration update
    service.updateModuleConfig(
      guildId,
      'voice',
      {
        config: {
          defaultUserLimit: 5,
        },
      },
      actor,
    );

    assert.equal(service.getModuleConfig(guildId, 'voice').config.defaultUserLimit, 5);

    logger.info('Module configuration update passed');

    // Validation rejection
    assert.throws(
      () => {
        service.updateGuildConfig(guildId, { timezone: 'invalid-timezone' }, actor);
      },
      (error: unknown) => error instanceof AppError && error.code === 'INVALID_CONFIGURATION',
    );

    logger.info('Invalid configuration rejected');

    // Repeated initialization
    service.initializeGuild(guildId, ['voice', 'community']);

    assert.equal(service.isModuleEnabled(guildId, 'voice'), true);

    assert.equal(service.getGuildConfig(guildId).locale, 'id-ID');

    logger.info('Idempotent initialization passed');

    // Audit verification
    const logs = auditRepository.findByGuildId(guildId);

    assert.equal(logs.length, 3);

    logger.info('Automatic audit logging passed');

    // Transaction rollback verification
    database.sqlite.exec(`
      CREATE TRIGGER test_audit_failure
      BEFORE INSERT ON config_audit_logs
      BEGIN
        SELECT RAISE(ABORT, 'Test audit failure');
      END;
    `);

    try {
      assert.throws(() => {
        service.setModuleEnabled(guildId, 'voice', false, actor);
      });

      assert.equal(service.isModuleEnabled(guildId, 'voice'), true);

      assert.equal(auditRepository.findByGuildId(guildId).length, 3);

      logger.info('Transaction rollback passed');
    } finally {
      database.sqlite.exec('DROP TRIGGER test_audit_failure');
    }

    logger.info('All configuration checks passed');
  } finally {
    database.close();
  }
}

try {
  checkConfiguration();
} catch (error: unknown) {
  logger.fatal(
    {
      error: serializeError(error),
    },
    'Configuration checks failed',
  );

  process.exitCode = 1;
}
