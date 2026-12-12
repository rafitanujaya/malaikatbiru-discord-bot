import {
  ChannelType,
  DiscordAPIError,
  PermissionFlagsBits,
  RESTJSONErrorCodes,
  type Client,
  type Guild,
  type PermissionResolvable,
} from 'discord.js';

import { env } from '../../../config/env.js';
import { logger } from '../../../infrastructure/logger/logger.js';
import { serializeError } from '../../../shared/utils/error.utils.js';
import { channelAutomationConfigSchema } from '../../channel-automation/schemas/channel-automation-config.schema.js';
import { communityConfigSchema } from '../../community/schemas/community-config.schema.js';
import type { ConfigurationService } from '../../configurations/services/configuration.service.js';
import { moderationConfigSchema } from '../../moderation/schemas/moderation-config.schema.js';
import { ticketConfigSchema } from '../../ticket/schemas/ticket-config.schema.js';
import { resolveTicketStaffRoleIds } from '../../ticket/utils/ticket-permission.utils.js';
import { voiceConfigSchema } from '../../voice/schemas/voice-config.schema.js';
import {
  MONITORED_MODULES,
  type MonitoredModule,
} from '../constants/module-health.constants.js';
import { MONITORING_MODULE_NAME } from '../constants/monitoring.constants.js';
import type {
  HealthCheckResult,
  ModuleHealth,
} from '../types/monitoring.types.js';

export class ModuleHealthService {
  private readonly logger = logger.child({
    module: MONITORING_MODULE_NAME,
    feature: 'module-health',
  });

  constructor(
    private readonly client: Client,
    private readonly configuration: ConfigurationService,
  ) {}

  async collect(guild: Guild): Promise<readonly ModuleHealth[]> {
    if (guild.id !== env.DISCORD_GUILD_ID) {
      return MONITORED_MODULES.map((module) => ({
        name: module.name,
        label: module.label,
        enabled: null,
        status: 'unknown',
        message: 'Module health is unavailable in this guild',
      }));
    }

    return Promise.all(
      MONITORED_MODULES.map((module) => this.checkModule(guild, module)),
    );
  }

  private async checkModule(
    guild: Guild,
    module: MonitoredModule,
  ): Promise<ModuleHealth> {
    let enabled: boolean | null = null;

    try {
      if (!module.configurable) {
        enabled = true;

        const result = this.checkSystemModule(module);

        return {
          name: module.name,
          label: module.label,
          enabled,
          ...result,
        };
      }

      enabled = this.configuration.isModuleEnabled(guild.id, module.name);

      if (!enabled) {
        return {
          name: module.name,
          label: module.label,
          enabled: false,
          status: 'disabled',
        };
      }

      const config = this.configuration.getModuleConfig(guild.id, module.name);

      const result = await this.checkModuleConfiguration(
        guild,
        module.name,
        config.config,
      );

      return {
        name: module.name,
        label: module.label,
        enabled,
        ...result,
      };
    } catch (error: unknown) {
      this.logger.warn(
        {
          guildId: guild.id,
          targetModule: module.name,
          error: serializeError(error),
        },
        'Module health check failed',
      );

      return {
        name: module.name,
        label: module.label,
        enabled,
        status: 'unknown',
        message: 'Unable to complete health check',
      };
    }
  }

  private checkSystemModule(module: MonitoredModule): HealthCheckResult {
    if (module.name === 'monitoring') {
      return {
        status: 'healthy',
        message: 'Monitoring collector is operational',
      };
    }

    if (!this.client.isReady()) {
      return {
        status: 'unhealthy',
        message: 'Discord client is not ready',
      };
    }

    return {
      status: 'healthy',
    };
  }

  private async checkModuleConfiguration(
    guild: Guild,
    moduleName: string,
    config: unknown,
  ): Promise<HealthCheckResult> {
    switch (moduleName) {
      case 'community':
        return this.checkCommunity(guild, config);

      case 'channel-automation':
        return this.checkChannelAutomation(guild, config);

      case 'voice':
        return this.checkVoice(guild, config);

      case 'moderation':
        return this.checkModeration(guild, config);

      case 'ticket':
        return this.checkTicket(guild, config);

      default:
        return this.checkBasicConfiguration(config);
    }
  }

  private checkBasicConfiguration(config: unknown): HealthCheckResult {
    if (!config || typeof config !== 'object' || Array.isArray(config)) {
      return {
        status: 'unhealthy',
        message: 'Module configuration is invalid',
      };
    }

    return {
      status: 'unknown',
      message: 'Configuration readable; runtime not verified',
    };
  }

  private async checkCommunity(
    guild: Guild,
    config: unknown,
  ): Promise<HealthCheckResult> {
    const parsed = communityConfigSchema.safeParse(config);

    if (!parsed.success) {
      return {
        status: 'unhealthy',
        message: 'Invalid community configuration',
      };
    }

    const { welcome, goodbye, serverStats } = parsed.data;

    if (welcome.enabled) {
      if (
        !welcome.channelId ||
        !(await this.checkChannelPermissions(
          guild,
          welcome.channelId,
          ChannelType.GuildText,
          [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
          ],
        ))
      ) {
        return {
          status: 'degraded',
          message: 'Welcome channel is unavailable or inaccessible',
        };
      }
    }

    if (goodbye.enabled) {
      if (
        !goodbye.channelId ||
        !(await this.checkChannelPermissions(
          guild,
          goodbye.channelId,
          ChannelType.GuildText,
          [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
          ],
        ))
      ) {
        return {
          status: 'degraded',
          message: 'Goodbye channel is unavailable or inaccessible',
        };
      }
    }

    if (serverStats.enabled) {
      const {
        categoryId,
        adventurersChannelId,
        botsChannelId,
      } = serverStats;

      if (!categoryId || !adventurersChannelId || !botsChannelId) {
        return {
          status: 'degraded',
          message: 'Server stats configuration is incomplete',
        };
      }

      const [category, adventurers, bots] = await Promise.all([
        this.fetchConfiguredChannel(guild, categoryId),
        this.fetchConfiguredChannel(guild, adventurersChannelId),
        this.fetchConfiguredChannel(guild, botsChannelId),
      ]);

      if (!category || category.type !== ChannelType.GuildCategory) {
        return {
          status: 'degraded',
          message: 'Server stats category is unavailable',
        };
      }

      if (
        !adventurers ||
        adventurers.type !== ChannelType.GuildVoice ||
        adventurers.parentId !== categoryId
      ) {
        return {
          status: 'degraded',
          message: 'Adventurers stats channel is unavailable or invalid',
        };
      }

      if (
        !bots ||
        bots.type !== ChannelType.GuildVoice ||
        bots.parentId !== categoryId
      ) {
        return {
          status: 'degraded',
          message: 'Bots stats channel is unavailable or invalid',
        };
      }

      const bot = guild.members.me;

      const permissions = [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.ManageChannels,
      ];

      if (
        !bot ||
        !adventurers.permissionsFor(bot)?.has(permissions) ||
        !bots.permissionsFor(bot)?.has(permissions)
      ) {
        return {
          status: 'degraded',
          message: 'Server stats permissions are insufficient',
        };
      }
    }

    return {
      status: 'healthy',
      message: 'Basic community checks passed',
    };
  }

  private async checkChannelAutomation(
    guild: Guild,
    config: unknown,
  ): Promise<HealthCheckResult> {
    const parsed = channelAutomationConfigSchema.safeParse(config);

    if (!parsed.success) {
      return {
        status: 'unhealthy',
        message: 'Invalid channel automation configuration',
      };
    }

    const activeRules = Object.entries(parsed.data.channels).filter(
      ([, rule]) => rule.enabled,
    );

    if (activeRules.length === 0) {
      return {
        status: 'healthy',
        message: 'Configuration valid; no active channel rules',
      };
    }

    const bot = guild.members.me;

    if (!bot) {
      return {
        status: 'unknown',
        message: 'Bot member is unavailable',
      };
    }

    for (const [channelId, rule] of activeRules) {
      const channel = await this.fetchConfiguredChannel(guild, channelId);

      if (!channel || channel.type !== ChannelType.GuildText) {
        return {
          status: 'degraded',
          message: `Automation channel ${channelId} is unavailable or invalid`,
        };
      }

      const requiredPermissions: bigint[] = [
        PermissionFlagsBits.ViewChannel,
      ];

      if (rule.contentValidation.mode !== 'any') {
        requiredPermissions.push(PermissionFlagsBits.ManageMessages);

        if (rule.invalidMessage.notify) {
          requiredPermissions.push(PermissionFlagsBits.SendMessages);
        }
      }

      if (rule.autoThread.enabled) {
        requiredPermissions.push(
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.CreatePublicThreads,
          PermissionFlagsBits.SendMessagesInThreads,
        );
      }

      if (rule.autoReaction.enabled) {
        requiredPermissions.push(
          PermissionFlagsBits.AddReactions,
          PermissionFlagsBits.ReadMessageHistory,
        );
      }

      if (rule.stickyMessage.enabled) {
        requiredPermissions.push(
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
        );
      }

      if (!channel.permissionsFor(bot)?.has(requiredPermissions)) {
        return {
          status: 'degraded',
          message: `Insufficient permissions in automation channel ${channelId}`,
        };
      }
    }

    return {
      status: 'healthy',
      message: `${activeRules.length} active channel rules verified`,
    };
  }

  private async checkVoice(
    guild: Guild,
    config: unknown,
  ): Promise<HealthCheckResult> {
    const parsed = voiceConfigSchema.safeParse(config);

    if (!parsed.success) {
      return {
        status: 'unhealthy',
        message: 'Invalid voice configuration',
      };
    }

    const {
      triggerChannelId,
      categoryId,
      controlChannelId,
      controlMessageId,
    } = parsed.data;

    if (!triggerChannelId || !categoryId) {
      return {
        status: 'degraded',
        message: 'Voice configuration is incomplete',
      };
    }

    const [triggerChannel, category] = await Promise.all([
      this.fetchConfiguredChannel(guild, triggerChannelId),
      this.fetchConfiguredChannel(guild, categoryId),
    ]);

    if (!triggerChannel || triggerChannel.type !== ChannelType.GuildVoice) {
      return {
        status: 'degraded',
        message: 'Join-to-create channel is unavailable or invalid',
      };
    }

    if (!category || category.type !== ChannelType.GuildCategory) {
      return {
        status: 'degraded',
        message: 'Temporary voice category is unavailable',
      };
    }

    const bot = guild.members.me;

    if (!bot) {
      return {
        status: 'unknown',
        message: 'Bot member is unavailable',
      };
    }

    if (
      !triggerChannel.permissionsFor(bot)?.has([
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.Connect,
        PermissionFlagsBits.MoveMembers,
      ])
    ) {
      return {
        status: 'degraded',
        message: 'Join-to-create channel permissions are insufficient',
      };
    }

    if (
      !category.permissionsFor(bot)?.has([
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.ManageRoles,
        PermissionFlagsBits.MoveMembers,
        PermissionFlagsBits.Connect,
      ])
    ) {
      return {
        status: 'degraded',
        message: 'Temporary voice category permissions are insufficient',
      };
    }

    if (controlChannelId || controlMessageId) {
      if (!controlChannelId || !controlMessageId) {
        return {
          status: 'degraded',
          message: 'Voice control panel configuration is incomplete',
        };
      }

      const controlChannel = await this.fetchConfiguredChannel(
        guild,
        controlChannelId,
      );

      if (!controlChannel || controlChannel.type !== ChannelType.GuildText) {
        return {
          status: 'degraded',
          message: 'Voice control channel is unavailable',
        };
      }

      if (
        !controlChannel.permissionsFor(bot)?.has([
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.EmbedLinks,
          PermissionFlagsBits.ReadMessageHistory,
        ])
      ) {
        return {
          status: 'degraded',
          message: 'Voice control channel permissions are insufficient',
        };
      }

      try {
        const message = await controlChannel.messages.fetch({
          message: controlMessageId,
          force: true,
        });

        if (message.author.id !== this.client.user?.id) {
          return {
            status: 'degraded',
            message: 'Voice control message is invalid',
          };
        }
      } catch (error: unknown) {
        if (
          error instanceof DiscordAPIError &&
          error.code === RESTJSONErrorCodes.UnknownMessage
        ) {
          return {
            status: 'degraded',
            message: 'Voice control message is unavailable',
          };
        }

        if (
          error instanceof DiscordAPIError &&
          (
            error.code === RESTJSONErrorCodes.MissingAccess ||
            error.code === RESTJSONErrorCodes.MissingPermissions
          )
        ) {
          return {
            status: 'degraded',
            message: 'Voice control message is inaccessible',
          };
        }

        throw error;
      }
    }

    return {
      status: 'healthy',
      message: 'Basic voice checks passed',
    };
  }

  private async checkModeration(
    guild: Guild,
    config: unknown,
  ): Promise<HealthCheckResult> {
    const parsed = moderationConfigSchema.safeParse(config);

    if (!parsed.success) {
      return {
        status: 'unhealthy',
        message: 'Invalid moderation configuration',
      };
    }

    const data = parsed.data;

    if (!data.logging.enabled) {
      return {
        status: 'healthy',
        message: 'Configuration valid; logging disabled',
      };
    }

    if (!data.logging.channelId) {
      return {
        status: 'degraded',
        message: 'Moderation log channel is not configured',
      };
    }

    const available = await this.checkTextChannel(
      guild,
      data.logging.channelId,
    );

    if (!available) {
      return {
        status: 'degraded',
        message: 'Moderation log channel is unavailable',
      };
    }

    return {
      status: 'healthy',
      message: 'Basic moderation checks passed',
    };
  }

  private async checkTicket(
    guild: Guild,
    config: unknown,
  ): Promise<HealthCheckResult> {
    const parsed = ticketConfigSchema.safeParse(config);

    if (!parsed.success) {
      return {
        status: 'unhealthy',
        message: 'Invalid ticket configuration',
      };
    }

    const data = parsed.data;

    if (
      !data.panelChannelId ||
      !data.panelMessageId ||
      !data.ticketCategoryId ||
      !data.logChannelId
    ) {
      return {
        status: 'degraded',
        message: 'Ticket configuration is incomplete',
      };
    }

    const enabledCategories = Object.entries(data.categories).filter(
      ([, category]) => category.enabled,
    );

    if (enabledCategories.length === 0) {
      return {
        status: 'degraded',
        message: 'No ticket categories are enabled',
      };
    }

    const [panelAvailable, logAvailable, category] = await Promise.all([
      this.checkTextChannel(guild, data.panelChannelId),
      this.checkTextChannel(guild, data.logChannelId),
      guild.channels.fetch(data.ticketCategoryId, { force: true }),
    ]);

    if (!panelAvailable) {
      return {
        status: 'degraded',
        message: 'Support Center channel is unavailable',
      };
    }

    if (!logAvailable) {
      return {
        status: 'degraded',
        message: 'Ticket log channel is unavailable',
      };
    }

    if (!category || category.type !== ChannelType.GuildCategory) {
      return {
        status: 'degraded',
        message: 'Ticket category is unavailable',
      };
    }

    const bot = guild.members.me;

    if (
      !bot ||
      !category.permissionsFor(bot)?.has([
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.ManageRoles,
      ])
    ) {
      return {
        status: 'degraded',
        message: 'Ticket category permissions are insufficient',
      };
    }

    for (const categoryName of Object.keys(data.categories) as
      (keyof typeof data.categories)[]) {
      if (!data.categories[categoryName].enabled) {
        continue;
      }

      const roleIds = resolveTicketStaffRoleIds(data, categoryName);

      if (
        roleIds.length === 0 ||
        roleIds.some(
          (roleId) => roleId === guild.id || !guild.roles.cache.has(roleId),
        )
      ) {
        return {
          status: 'degraded',
          message: 'Ticket staff roles are unavailable',
        };
      }
    }

    const panelChannel = guild.channels.cache.get(data.panelChannelId);

    if (!panelChannel || panelChannel.type !== ChannelType.GuildText) {
      return {
        status: 'degraded',
        message: 'Support Center channel is unavailable',
      };
    }

    const panel = await panelChannel.messages.fetch({
      message: data.panelMessageId,
      force: true,
    });

    if (panel.author.id !== this.client.user?.id) {
      return {
        status: 'degraded',
        message: 'Support Center panel is invalid',
      };
    }

    return {
      status: 'healthy',
      message: 'Basic ticket checks passed',
    };
  }

  private async checkTextChannel(
    guild: Guild,
    channelId: string,
  ): Promise<boolean> {
    return this.checkChannelPermissions(
      guild,
      channelId,
      ChannelType.GuildText,
      [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.EmbedLinks,
      ],
    );
  }

  private async checkChannelPermissions(
    guild: Guild,
    channelId: string,
    expectedType: ChannelType,
    permissions: PermissionResolvable,
  ): Promise<boolean> {
    const channel = await this.fetchConfiguredChannel(guild, channelId);

    if (!channel || channel.type !== expectedType) {
      return false;
    }

    const bot = guild.members.me;

    if (!bot) {
      return false;
    }

    return channel.permissionsFor(bot)?.has(permissions) ?? false;
  }

  private async fetchConfiguredChannel(
    guild: Guild,
    channelId: string,
  ) {
    try {
      return await guild.channels.fetch(channelId, {
        force: true,
      });
    } catch (error: unknown) {
      if (
        error instanceof DiscordAPIError &&
        (
          error.code === RESTJSONErrorCodes.UnknownChannel ||
          error.code === RESTJSONErrorCodes.MissingAccess ||
          error.code === RESTJSONErrorCodes.MissingPermissions
        )
      ) {
        return null;
      }

      throw error;
    }
  }
}