import { logger } from '../../../infrastructure/logger/logger.js';

import { AppError } from '../../../shared/errors/app.error.js';

import type { ConfigurationService } from '../../configurations/services/configuration.service.js';

import {
  channelAutomationConfigSchema,
  channelRuleSchema,
  type ChannelAutomationConfig,
  type ChannelRule,
} from '../schemas/channel-automation-config.schema.js';

export const CHANNEL_AUTOMATION_MODULE_NAME = 'channel-automation';

export type ChannelConfigurationActor = {
  readonly actorId: string | null;
  readonly source: 'discord' | 'internal' | 'system';
};

export type ChannelRuleUpdate = {
  readonly enabled?: boolean;
  readonly contentValidation?: Partial<ChannelRule['contentValidation']>;
  readonly autoThread?: Partial<ChannelRule['autoThread']>;
  readonly autoReaction?: Partial<ChannelRule['autoReaction']>;
  readonly stickyMessage?: Partial<ChannelRule['stickyMessage']>;
  readonly invalidMessage?: Partial<ChannelRule['invalidMessage']>;
};

export class ChannelManagementService {
  private readonly logger = logger.child({
    module: CHANNEL_AUTOMATION_MODULE_NAME,
    feature: 'management',
  });

  constructor(private readonly configuration: ConfigurationService) {}

  isModuleEnabled(guildId: string): boolean {
    return this.configuration.isModuleEnabled(guildId, CHANNEL_AUTOMATION_MODULE_NAME);
  }

  getConfig(guildId: string): ChannelAutomationConfig {
    const moduleConfig = this.configuration.getModuleConfig(
      guildId,
      CHANNEL_AUTOMATION_MODULE_NAME,
    );

    const result = channelAutomationConfigSchema.safeParse(moduleConfig.config);

    if (!result.success) {
      throw new AppError({
        code: 'INVALID_CHANNEL_AUTOMATION_CONFIG',
        category: 'VALIDATION',
        message: 'Stored channel automation configuration is invalid',
        userMessage: 'Konfigurasi channel automation tidak valid.',
        cause: result.error,
      });
    }

    return result.data;
  }

  getChannelRule(guildId: string, channelId: string): ChannelRule | undefined {
    return this.getConfig(guildId).channels[channelId];
  }

  getActiveChannelRule(guildId: string, channelId: string): ChannelRule | undefined {
    // Validate module state.
    if (!this.isModuleEnabled(guildId)) {
      return undefined;
    }

    // Validate individual channel state.
    const rule = this.getChannelRule(guildId, channelId);

    return rule?.enabled ? rule : undefined;
  }

  setModuleEnabled(guildId: string, enabled: boolean, actor: ChannelConfigurationActor): void {
    // Validate configuration before enabling the module.
    if (enabled) {
      this.getConfig(guildId);
    }

    // Skip unchanged module state.
    if (this.isModuleEnabled(guildId) === enabled) {
      return;
    }

    this.configuration.setModuleEnabled(guildId, CHANNEL_AUTOMATION_MODULE_NAME, enabled, actor);

    this.logger.info(
      {
        guildId,
        enabled,
        actorId: actor.actorId,
        source: actor.source,
      },
      'Channel automation module state updated',
    );
  }

  updateChannelRule(
    guildId: string,
    channelId: string,
    update: ChannelRuleUpdate,
    actor: ChannelConfigurationActor,
  ): ChannelRule {
    // Retrieve current configuration.
    const currentConfig = this.getConfig(guildId);

    const existingRule = currentConfig.channels[channelId];

    const currentRule = existingRule ?? channelRuleSchema.parse({});

    // Merge partial updates with existing configuration.
    const result = channelRuleSchema.safeParse({
      ...currentRule,
      ...update,

      contentValidation: {
        ...currentRule.contentValidation,
        ...update.contentValidation,
      },

      autoThread: {
        ...currentRule.autoThread,
        ...update.autoThread,
      },

      autoReaction: {
        ...currentRule.autoReaction,
        ...update.autoReaction,
      },

      stickyMessage: {
        ...currentRule.stickyMessage,
        ...update.stickyMessage,
      },

      invalidMessage: {
        ...currentRule.invalidMessage,
        ...update.invalidMessage,
      },
    });

    // Validate merged channel configuration.
    if (!result.success) {
      throw new AppError({
        code: 'INVALID_CHANNEL_RULE',
        category: 'VALIDATION',
        message: 'Channel rule validation failed',
        userMessage: 'Pengaturan channel automation tidak valid.',
        cause: result.error,
      });
    }

    // Persist channel configuration.
    this.saveConfig(
      guildId,
      {
        channels: {
          ...currentConfig.channels,
          [channelId]: result.data,
        },
      },
      actor,
    );

    // Log successful configuration changes.
    this.logger.info(
      {
        guildId,
        channelId,
        actorId: actor.actorId,
        source: actor.source,
        action: existingRule ? 'update' : 'create',
        enabled: result.data.enabled,
        contentMode: result.data.contentValidation.mode,
        autoThreadEnabled: result.data.autoThread.enabled,
        autoReactionEnabled: result.data.autoReaction.enabled,
        stickyMessageEnabled: result.data.stickyMessage.enabled,
      },
      'Channel automation rule saved',
    );

    return result.data;
  }

  removeChannelRule(guildId: string, channelId: string, actor: ChannelConfigurationActor): boolean {
    const currentConfig = this.getConfig(guildId);

    // Skip unconfigured channels.
    if (!Object.hasOwn(currentConfig.channels, channelId)) {
      return false;
    }

    const channels = {
      ...currentConfig.channels,
    };

    delete channels[channelId];

    // Persist updated configuration.
    this.saveConfig(guildId, { channels }, actor);

    this.logger.info(
      {
        guildId,
        channelId,
        actorId: actor.actorId,
        source: actor.source,
      },
      'Channel automation rule removed',
    );

    return true;
  }

  private saveConfig(
    guildId: string,
    config: ChannelAutomationConfig,
    actor: ChannelConfigurationActor,
  ): void {
    // Validate the complete module configuration.
    const result = channelAutomationConfigSchema.safeParse(config);

    if (!result.success) {
      throw new AppError({
        code: 'INVALID_CHANNEL_AUTOMATION_CONFIG',
        category: 'VALIDATION',
        message: 'Channel automation configuration validation failed',
        userMessage: 'Konfigurasi channel automation tidak valid.',
        cause: result.error,
      });
    }

    // ConfigurationService handles persistence,
    // database transactions, cache, and audit logging.
    this.configuration.updateModuleConfig(
      guildId,
      CHANNEL_AUTOMATION_MODULE_NAME,
      {
        config: result.data,
      },
      actor,
    );
  }
}
