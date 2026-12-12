
import { env } from '../../../config/env.js';

import { logger } from '../../../infrastructure/logger/logger.js';

import { AppError } from '../../../shared/errors/app.error.js';

import type { ConfigurationService } from '../../configurations/services/configuration.service.js';

import { MODERATION_MODULE_NAME } from '../constants/moderation.constants.js';

import {
  moderationConfigSchema,
  type ModerationConfig,
} from '../schemas/moderation-config.schema.js';

import type { ModerationConfigurationActor } from '../types/moderation.types.js';

export type ModerationConfigUpdate = {
  [Key in keyof ModerationConfig]?: Partial<
    ModerationConfig[Key]
  >;
};

export class ModerationManagementService {
  private readonly logger = logger.child({
    module: MODERATION_MODULE_NAME,
    feature: 'management',
  });

  constructor(
    private readonly configuration: ConfigurationService,
  ) {}

  isModuleEnabled(guildId: string): boolean {
    this.validateGuild(guildId);

    return this.configuration.isModuleEnabled(
      guildId,
      MODERATION_MODULE_NAME,
    );
  }

  getConfig(guildId: string): ModerationConfig {
    this.validateGuild(guildId);

    const moduleConfig =
      this.configuration.getModuleConfig(
        guildId,
        MODERATION_MODULE_NAME,
      );

    const result = moderationConfigSchema.safeParse(
      moduleConfig.config,
    );

    if (!result.success) {
      throw new AppError({
        code: 'INVALID_MODERATION_CONFIG',
        category: 'VALIDATION',
        message: 'Stored moderation configuration is invalid',
        cause: result.error,
      });
    }

    return result.data;
  }

  getActiveConfig(
    guildId: string,
  ): ModerationConfig | undefined {
    if (
      guildId !== env.DISCORD_GUILD_ID ||
      !this.isModuleEnabled(guildId)
    ) {
      return undefined;
    }

    return this.getConfig(guildId);
  }

  requireActiveConfig(
    guildId: string,
  ): ModerationConfig {
    this.validateGuild(guildId);

    const config = this.getActiveConfig(guildId);

    if (!config) {
      throw new AppError({
        code: 'MODERATION_MODULE_DISABLED',
        category: 'CONFLICT',
        message: 'Moderation module is disabled',
        userMessage:
          'Moderation is currently disabled.',
      });
    }

    return config;
  }

  isConfigured(guildId: string): boolean {
    const config = this.getConfig(guildId);

    return (
      !config.logging.enabled ||
      config.logging.channelId !== null
    );
  }

  setModuleEnabled(
    guildId: string,
    enabled: boolean,
    actor: ModerationConfigurationActor,
  ): void {
    this.validateGuild(guildId);

    if (enabled) {
      this.validateRequiredConfig(
        this.getConfig(guildId),
      );
    }

    if (this.isModuleEnabled(guildId) === enabled) {
      return;
    }

    this.configuration.setModuleEnabled(
      guildId,
      MODERATION_MODULE_NAME,
      enabled,
      actor,
    );

    this.logger.info(
      {
        guildId,
        enabled,
        actorId: actor.actorId,
        source: actor.source,
      },
      'Moderation module state updated',
    );
  }

  previewConfig(
    guildId: string,
    update: ModerationConfigUpdate,
  ): ModerationConfig {
    const currentConfig = this.getConfig(guildId);

    const result = moderationConfigSchema.safeParse({
      ...currentConfig,
      ...update,

      logging: {
        ...currentConfig.logging,
        ...update.logging,
      },

      notifications: {
        ...currentConfig.notifications,
        ...update.notifications,
      },

      antiSpam: {
        ...currentConfig.antiSpam,
        ...update.antiSpam,
      },

      antiPhishing: {
        ...currentConfig.antiPhishing,
        ...update.antiPhishing,
      },

      autoMod: {
        ...currentConfig.autoMod,
        ...update.autoMod,
      },

      exemptions: {
        ...currentConfig.exemptions,
        ...update.exemptions,
      },
    });

    if (!result.success) {
      throw new AppError({
        code: 'INVALID_MODERATION_CONFIG_UPDATE',
        category: 'VALIDATION',
        message: 'Moderation configuration update is invalid',
        userMessage: 'Invalid moderation configuration.',
        cause: result.error,
      });
    }

    if (this.isModuleEnabled(guildId)) {
      this.validateRequiredConfig(result.data);
    }

    return result.data;
  }

  updateConfig(
    guildId: string,
    update: ModerationConfigUpdate,
    actor: ModerationConfigurationActor,
  ): ModerationConfig {
    const config = this.previewConfig(
      guildId,
      update,
    );

    this.configuration.updateModuleConfig(
      guildId,
      MODERATION_MODULE_NAME,
      {
        config,
      },
      actor,
    );

    this.logger.info(
      {
        guildId,
        actorId: actor.actorId,
        source: actor.source,
        loggingEnabled: config.logging.enabled,
        logChannelId: config.logging.channelId,
        antiSpamEnabled: config.antiSpam.enabled,
        antiPhishingEnabled: config.antiPhishing.enabled,
        autoModEnabled: config.autoMod.enabled,
        notificationEnabled:
          config.notifications.notifyMember,
      },
      'Moderation configuration updated',
    );

    return config;
  }

  private validateRequiredConfig(
    config: ModerationConfig,
  ): void {
    if (
      config.logging.enabled &&
      !config.logging.channelId
    ) {
      throw new AppError({
        code: 'MODERATION_CONFIG_INCOMPLETE',
        category: 'VALIDATION',
        message: 'Moderation log channel is not configured',
        userMessage:
          'Please configure the moderation log channel first.',
      });
    }
  }

  private validateGuild(guildId: string): void {
    if (guildId !== env.DISCORD_GUILD_ID) {
      throw new AppError({
        code: 'MODERATION_INVALID_GUILD',
        category: 'PERMISSION',
        message: 'Moderation is unavailable in this guild',
      });
    }
  }
}
