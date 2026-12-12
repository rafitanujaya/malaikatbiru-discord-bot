import { env } from '../../../config/env.js';

import { logger } from '../../../infrastructure/logger/logger.js';

import { AppError } from '../../../shared/errors/app.error.js';

import type { ConfigurationService } from '../../configurations/services/configuration.service.js';

import { voiceConfigSchema, type VoiceConfig } from '../schemas/voice-config.schema.js';

export const VOICE_MODULE_NAME = 'voice';

export type VoiceConfigurationActor = Parameters<ConfigurationService['setModuleEnabled']>[3];

export type VoiceConfigUpdate = Partial<VoiceConfig>;

export class VoiceManagementService {
  private readonly logger = logger.child({
    module: VOICE_MODULE_NAME,
    feature: 'management',
  });

  constructor(private readonly configuration: ConfigurationService) {}

  isModuleEnabled(guildId: string): boolean {
    return this.configuration.isModuleEnabled(guildId, VOICE_MODULE_NAME);
  }

  getConfig(guildId: string): VoiceConfig {
    this.validateGuild(guildId);

    const moduleConfig = this.configuration.getModuleConfig(guildId, VOICE_MODULE_NAME);

    const result = voiceConfigSchema.safeParse(moduleConfig.config);

    if (!result.success) {
      throw new AppError({
        code: 'INVALID_VOICE_CONFIG',
        category: 'VALIDATION',
        message: 'Stored voice configuration is invalid',
        cause: result.error,
      });
    }

    return result.data;
  }

  getActiveConfig(guildId: string): VoiceConfig | undefined {
    if (guildId !== env.DISCORD_GUILD_ID || !this.isModuleEnabled(guildId)) {
      return undefined;
    }

    return this.getConfig(guildId);
  }

  setModuleEnabled(guildId: string, enabled: boolean, actor: VoiceConfigurationActor): void {
    this.validateGuild(guildId);

    // Validate required configuration before activation.
    if (enabled) {
      const config = this.getConfig(guildId);

      this.validateRequiredConfig(config);
    }

    // Skip unchanged module state.
    if (this.isModuleEnabled(guildId) === enabled) {
      return;
    }

    this.configuration.setModuleEnabled(guildId, VOICE_MODULE_NAME, enabled, actor);

    this.logger.info(
      {
        guildId,
        enabled,
        actorId: actor.actorId,
        source: actor.source,
      },
      'Voice management module state updated',
    );
  }

  previewConfig(guildId: string, update: VoiceConfigUpdate): VoiceConfig {
    const currentConfig = this.getConfig(guildId);

    const result = voiceConfigSchema.safeParse({
      ...currentConfig,
      ...update,
    });

    if (!result.success) {
      throw new AppError({
        code: 'INVALID_VOICE_CONFIG_UPDATE',
        category: 'VALIDATION',
        message: 'Voice configuration update is invalid',
        userMessage: 'Invalid voice configuration.',
        cause: result.error,
      });
    }

    // Prevent incomplete configuration while active.
    if (this.isModuleEnabled(guildId)) {
      this.validateRequiredConfig(result.data);
    }

    return result.data;
  }

  updateConfig(
    guildId: string,
    update: VoiceConfigUpdate,
    actor: VoiceConfigurationActor,
  ): VoiceConfig {
    const config = this.previewConfig(guildId, update);

    // Persist through the centralized configuration service.
    this.configuration.updateModuleConfig(
      guildId,
      VOICE_MODULE_NAME,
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
        triggerChannelId: config.triggerChannelId,
        categoryId: config.categoryId,
        controlChannelId: config.controlChannelId,
        defaultUserLimit: config.defaultUserLimit,
        defaultLocked: config.defaultLocked,
        cleanupDelaySeconds: config.cleanupDelaySeconds,
        maxTemporaryChannels: config.maxTemporaryChannels,
        transferOwnershipOnLeave: config.transferOwnershipOnLeave,
      },
      'Voice configuration updated',
    );

    return config;
  }

  isConfigured(guildId: string): boolean {
    const config = this.getConfig(guildId);

    return Boolean(config.triggerChannelId && config.categoryId && config.controlChannelId);
  }

  private validateRequiredConfig(config: VoiceConfig): void {
    if (!config.triggerChannelId || !config.categoryId || !config.controlChannelId) {
      throw new AppError({
        code: 'VOICE_CONFIG_INCOMPLETE',
        category: 'VALIDATION',
        message: 'Required voice configuration is incomplete',
        userMessage: 'Please complete the voice setup before enabling this module.',
      });
    }
  }

  private validateGuild(guildId: string): void {
    if (guildId !== env.DISCORD_GUILD_ID) {
      throw new AppError({
        code: 'VOICE_INVALID_GUILD',
        category: 'PERMISSION',
        message: 'Voice management is unavailable in this guild',
      });
    }
  }
}
