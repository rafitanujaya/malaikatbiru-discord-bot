import type { z } from 'zod';

import type { AppDatabase } from '../../../infrastructure/database/database.js';

import type { GuildConfig, ModuleConfig } from '../../../infrastructure/database/schema/index.js';

import { AppError } from '../../../shared/errors/app.error.js';

import { GuildConfigRepository } from '../repositories/guild-config.repository.js';
import { ModuleConfigRepository } from '../repositories/module-config.repository.js';
import { ConfigAuditLogRepository } from '../repositories/config-audit-log.repository.js';

import { guildIdSchema, guildConfigUpdateSchema } from '../schemas/guild-config.validation.js';

import { moduleNameSchema, moduleConfigUpdateSchema } from '../schemas/module-config.validation.js';

import type { ConfigurationActor } from '../types/configuration.types.js';

import { ConfigurationCache } from '../cache/configuration.cache.js';

export class ConfigurationService {
  private readonly guildRepository: GuildConfigRepository;
  private readonly moduleRepository: ModuleConfigRepository;
  private readonly cache = new ConfigurationCache();

  constructor(private readonly db: AppDatabase) {
    this.guildRepository = new GuildConfigRepository(db);
    this.moduleRepository = new ModuleConfigRepository(db);
  }

  initializeGuild(guildId: string, moduleNames: readonly string[]): void {
    const validGuildId = this.validate(guildIdSchema, guildId);

    const validModuleNames = moduleNames.map((name) => this.validate(moduleNameSchema, name));

    this.db.transaction((tx) => {
      const guildRepository = new GuildConfigRepository(tx);

      const moduleRepository = new ModuleConfigRepository(tx);

      guildRepository.ensure(validGuildId);

      for (const moduleName of validModuleNames) {
        moduleRepository.ensure(validGuildId, moduleName);
      }
    });

    this.refreshGuildCache(validGuildId);
  }

  getGuildConfig(guildId: string): GuildConfig {
    const cached = this.cache.getGuild(guildId);

    if (cached) {
      return cached;
    }

    const config = this.guildRepository.findById(guildId);

    if (!config) {
      throw new AppError({
        code: 'GUILD_CONFIG_NOT_FOUND',
        category: 'NOT_FOUND',
        message: 'Guild configuration not found',
        userMessage: 'Server configuration is unavailable.',
      });
    }

    this.cache.setGuild(config);

    return config;
  }

  getModuleConfig(guildId: string, moduleName: string): ModuleConfig {
    const config = this.findModuleConfig(guildId, moduleName);

    if (!config) {
      throw new AppError({
        code: 'MODULE_CONFIG_NOT_FOUND',
        category: 'NOT_FOUND',
        message: 'Module configuration not found',
        userMessage: 'Module configuration is unavailable.',
      });
    }

    return config;
  }

  getModuleConfigs(guildId: string): ModuleConfig[] {
    return this.moduleRepository.findByGuildId(guildId);
  }

  isModuleEnabled(guildId: string, moduleName: string): boolean {
    const config = this.findModuleConfig(guildId, moduleName);

    return config?.enabled ?? false;
  }

  updateGuildConfig(guildId: string, input: unknown, actor: ConfigurationActor): GuildConfig {
    const data = this.validate(guildConfigUpdateSchema, input);

    const updated = this.db.transaction((tx) => {
      const repository = new GuildConfigRepository(tx);

      const auditRepository = new ConfigAuditLogRepository(tx);

      const previous = repository.findById(guildId);

      if (!previous) {
        throw new AppError({
          code: 'GUILD_CONFIG_NOT_FOUND',
          category: 'NOT_FOUND',
          message: 'Guild configuration not found',
          userMessage: 'Server configuration is unavailable.',
        });
      }

      const next = repository.update(guildId, data);

      if (!next) {
        throw new AppError({
          code: 'GUILD_CONFIG_UPDATE_FAILED',
          category: 'INTERNAL',
          message: 'Guild configuration update failed',
        });
      }

      auditRepository.create({
        guildId,
        actorId: actor.actorId,
        source: actor.source,
        action: 'update',

        oldValue: {
          locale: previous.locale,
          timezone: previous.timezone,
        },

        newValue: {
          locale: next.locale,
          timezone: next.timezone,
        },
      });

      return next;
    });

    this.cache.setGuild(updated);

    return updated;
  }

  updateModuleConfig(
    guildId: string,
    moduleName: string,
    input: unknown,
    actor: ConfigurationActor,
  ): ModuleConfig {
    const validModuleName = this.validate(moduleNameSchema, moduleName);

    const data = this.validate(moduleConfigUpdateSchema, input);

    const updated = this.db.transaction((tx) => {
      const repository = new ModuleConfigRepository(tx);

      const auditRepository = new ConfigAuditLogRepository(tx);

      const previous = repository.findById(guildId, validModuleName);

      if (!previous) {
        throw new AppError({
          code: 'MODULE_CONFIG_NOT_FOUND',
          category: 'NOT_FOUND',
          message: 'Module configuration not found',
          userMessage: 'Module configuration is unavailable.',
        });
      }

      const next = repository.update(guildId, validModuleName, data);

      if (!next) {
        throw new AppError({
          code: 'MODULE_CONFIG_UPDATE_FAILED',
          category: 'INTERNAL',
          message: 'Module configuration update failed',
        });
      }

      auditRepository.create({
        guildId,
        moduleName: validModuleName,
        actorId: actor.actorId,
        source: actor.source,
        action: 'update',

        oldValue: {
          enabled: previous.enabled,
          config: previous.config,
        },

        newValue: {
          enabled: next.enabled,
          config: next.config,
        },
      });

      return next;
    });

    this.cache.setModule(updated);

    return updated;
  }

  setModuleEnabled(
    guildId: string,
    moduleName: string,
    enabled: boolean,
    actor: ConfigurationActor,
  ): ModuleConfig {
    return this.updateModuleConfig(guildId, moduleName, { enabled }, actor);
  }

  private findModuleConfig(guildId: string, moduleName: string): ModuleConfig | undefined {
    const cached = this.cache.getModule(guildId, moduleName);

    if (cached) {
      return cached;
    }

    const config = this.moduleRepository.findById(guildId, moduleName);

    if (config) {
      this.cache.setModule(config);
    }

    return config;
  }

  refreshGuildCache(guildId: string): void {
    const guild = this.guildRepository.findById(guildId);

    if (!guild) {
      this.cache.invalidateGuild(guildId);

      throw new AppError({
        code: 'GUILD_CONFIG_NOT_FOUND',
        category: 'NOT_FOUND',
        message: 'Guild configuration not found',
        userMessage: 'Server configuration is unavailable.',
      });
    }

    const modules = this.moduleRepository.findByGuildId(guildId);

    this.cache.invalidateGuild(guildId);

    this.cache.setGuild(guild);

    for (const module of modules) {
      this.cache.setModule(module);
    }
  }

  private validate<T>(schema: z.ZodType<T>, input: unknown): T {
    const result = schema.safeParse(input);

    if (!result.success) {
      throw new AppError({
        code: 'INVALID_CONFIGURATION',
        category: 'VALIDATION',
        message: 'Configuration validation failed',
        userMessage: 'The provided configuration is invalid.',
        cause: result.error,
      });
    }

    return result.data;
  }
}
