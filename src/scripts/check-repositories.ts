import assert from 'node:assert/strict';

import { migrate } from 'drizzle-orm/better-sqlite3/migrator';

import { createDatabase } from '../infrastructure/database/database.js';
import { logger } from '../infrastructure/logger/logger.js';

import { GuildConfigRepository } from '../modules/configurations/repositories/guild-config.repository.js'; 
import { ModuleConfigRepository } from '../modules/configurations/repositories/module-config.repository.js';
import { ConfigAuditLogRepository } from '../modules/configurations/repositories/config-audit-log.repository.js'; 

import { serializeError } from '../shared/utils/error.utils.js';

function checkRepositories(): void {
  const database = createDatabase(':memory:');

  try {
    migrate(database.db, {
      migrationsFolder: './drizzle',
    });

    const guildRepository =
      new GuildConfigRepository(database.db);

    const moduleRepository =
      new ModuleConfigRepository(database.db);

    const auditRepository =
      new ConfigAuditLogRepository(database.db);

    const guildId = '123456789012345678';

    // Test guild initialization
    guildRepository.ensure(guildId);
    guildRepository.ensure(guildId);

    const guild = guildRepository.findById(guildId);

    assert.ok(guild);
    assert.equal(guild.locale, 'en-US');
    assert.equal(guildRepository.findAll().length, 1);

    logger.info('Guild initialization passed');

    // Test guild update
    const updatedGuild = guildRepository.update(
      guildId,
      { locale: 'id-ID' },
    );

    assert.equal(updatedGuild?.locale, 'id-ID');

    logger.info('Guild update passed');

    // Test module initialization
    moduleRepository.ensure(guildId, 'voice');
    moduleRepository.ensure(guildId, 'voice');

    const module = moduleRepository.findById(
      guildId,
      'voice',
    );

    assert.equal(module?.enabled, false);

    logger.info('Module initialization passed');

    // Test module upsert
    const updatedModule = moduleRepository.upsert(
      guildId,
      'voice',
      {
        enabled: true,
        config: {
          defaultUserLimit: 5,
        },
      },
    );

    assert.equal(updatedModule.enabled, true);
    assert.equal(
      updatedModule.config.defaultUserLimit,
      5,
    );

    assert.equal(
      moduleRepository.findByGuildId(guildId).length,
      1,
    );

    logger.info('Module upsert passed');

    // Test audit log
    const auditLog = auditRepository.create({
      guildId,
      moduleName: 'voice',
      source: 'system',
      action: 'update',
      oldValue: {
        enabled: false,
      },
      newValue: {
        enabled: true,
      },
    });

    assert.ok(auditLog.id);

    assert.equal(
      auditRepository.findByGuildId(guildId).length,
      1,
    );

    logger.info('Audit log creation passed');

    logger.info('All repository checks passed');
  } finally {
    database.close();
  }
}

try {
  checkRepositories();
} catch (error: unknown) {
  logger.fatal(
    {
      error: serializeError(error),
    },
    'Repository checks failed',
  );

  process.exitCode = 1;
}