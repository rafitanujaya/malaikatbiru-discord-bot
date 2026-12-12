import { ChannelType, PermissionFlagsBits, type Guild, type GuildMember } from 'discord.js';

import { AppError } from '../../../shared/errors/app.error.js';

import type { ConfigurationService } from '../../configurations/services/configuration.service.js';

import type { ConfigurationActor } from '../../configurations/types/configuration.types.js';

import { communityConfigSchema } from '../schemas/community-config.schema.js';

import { serverStatsConfigSchema, type ServerStatsConfig } from '../schemas/server-stats.schema.js';

import { SERVER_STATS_CATEGORY_NAME } from '../templates/server-stats.template.js';

export class ServerStatsManagementService {
  private readonly activeSetups = new Set<string>();

  constructor(private readonly configuration: ConfigurationService) {}

  getConfig(guildId: string): ServerStatsConfig {
    const moduleConfig = this.configuration.getModuleConfig(guildId, 'community');

    return communityConfigSchema.parse(moduleConfig.config).serverStats;
  }

  isCommunityEnabled(guildId: string): boolean {
    return this.configuration.isModuleEnabled(guildId, 'community');
  }

  async setup(guild: Guild, actor: ConfigurationActor): Promise<ServerStatsConfig> {
    if (this.activeSetups.has(guild.id)) {
      throw new AppError({
        code: 'SERVER_STATS_SETUP_IN_PROGRESS',
        category: 'CONFLICT',
        message: 'Server stats setup is already running',
        userMessage: 'Server stats setup is already in progress.',
      });
    }

    this.activeSetups.add(guild.id);

    try {
      const botMember = guild.members.me ?? (await guild.members.fetchMe());

      const current = this.getConfig(guild.id);

      // Resolve existing category
      let category = current.categoryId ? await guild.channels.fetch(current.categoryId) : null;

      if (category && category.type !== ChannelType.GuildCategory) {
        throw new AppError({
          code: 'SERVER_STATS_CATEGORY_INVALID',
          category: 'VALIDATION',
          message: 'Configured stats category is invalid',
          userMessage: 'The configured stats category is invalid.',
        });
      }

      // Create category if not configured
      if (!category) {
        this.validateSetupPermissions(botMember);

        category = await guild.channels.create({
          name: SERVER_STATS_CATEGORY_NAME,

          type: ChannelType.GuildCategory,

          permissionOverwrites: [
            {
              id: guild.roles.everyone.id,

              allow: [PermissionFlagsBits.ViewChannel],

              deny: [PermissionFlagsBits.Connect],
            },
          ],

          reason: 'Aoi server stats setup',
        });
      }

      // Persist category immediately
      let config = this.saveConfig(
        guild.id,
        {
          ...current,
          enabled: false,
          categoryId: category.id,
        },
        actor,
      );

      // Resolve or create Adventurers counter
      const adventurersChannelId = await this.ensureCounterChannel(
        guild,
        botMember,
        category.id,
        config.adventurersChannelId,
        '「💙」Adventurers: --',
      );

      config = this.saveConfig(
        guild.id,
        {
          ...config,
          adventurersChannelId,
        },
        actor,
      );

      // Resolve or create Bots counter
      const botsChannelId = await this.ensureCounterChannel(
        guild,
        botMember,
        category.id,
        config.botsChannelId,
        '「🤖」Bots: --',
      );

      config = this.saveConfig(
        guild.id,
        {
          ...config,
          botsChannelId,
          enabled: current.enabled,
        },
        actor,
      );

      return config;
    } finally {
      this.activeSetups.delete(guild.id);
    }
  }

  async setEnabled(
    guild: Guild,
    enabled: boolean,
    actor: ConfigurationActor,
  ): Promise<ServerStatsConfig> {
    if (this.activeSetups.has(guild.id)) {
      throw new AppError({
        code: 'SERVER_STATS_SETUP_IN_PROGRESS',
        category: 'CONFLICT',
        message: 'Server stats setup is running',
        userMessage: 'Please try again after setup completes.',
      });
    }

    const current = this.getConfig(guild.id);

    if (enabled) {
      if (!current.categoryId || !current.adventurersChannelId || !current.botsChannelId) {
        throw new AppError({
          code: 'SERVER_STATS_NOT_CONFIGURED',
          category: 'VALIDATION',
          message: 'Server stats channels are not configured',
          userMessage: 'Run `/serverstats setup` first.',
        });
      }

      const category = await guild.channels.fetch(current.categoryId);

      if (!category || category.type !== ChannelType.GuildCategory) {
        throw new AppError({
          code: 'SERVER_STATS_CATEGORY_INVALID',
          category: 'VALIDATION',
          message: 'Server stats category is unavailable',
          userMessage: 'The stats category is unavailable.',
        });
      }

      const botMember = guild.members.me ?? (await guild.members.fetchMe());

      await this.validateCounterChannel(
        guild,
        botMember,
        current.categoryId,
        current.adventurersChannelId,
      );

      await this.validateCounterChannel(
        guild,
        botMember,
        current.categoryId,
        current.botsChannelId,
      );
    }

    const latest = this.getConfig(guild.id);

    if (
      this.activeSetups.has(guild.id) ||
      latest.categoryId !== current.categoryId ||
      latest.adventurersChannelId !== current.adventurersChannelId ||
      latest.botsChannelId !== current.botsChannelId
    ) {
      throw new AppError({
        code: 'SERVER_STATS_CONFIG_CHANGED',
        category: 'CONFLICT',
        message: 'Server stats configuration changed',
        userMessage: 'Configuration changed. Please try again.',
      });
    }

    return this.saveConfig(
      guild.id,
      {
        ...latest,
        enabled,
      },
      actor,
    );
  }

  private async ensureCounterChannel(
    guild: Guild,
    botMember: GuildMember,
    categoryId: string,
    channelId: string | null,
    name: string,
  ): Promise<string> {
    if (channelId) {
      const channel = await this.validateCounterChannel(guild, botMember, categoryId, channelId);

      return channel.id;
    }

    this.validateSetupPermissions(botMember);

    const channel = await guild.channels.create({
      name,

      type: ChannelType.GuildVoice,

      parent: categoryId,

      permissionOverwrites: [
        {
          id: guild.roles.everyone.id,

          allow: [PermissionFlagsBits.ViewChannel],

          deny: [PermissionFlagsBits.Connect],
        },
      ],

      reason: 'Aoi server stats setup',
    });

    return channel.id;
  }

  private async validateCounterChannel(
    guild: Guild,
    botMember: GuildMember,
    categoryId: string,
    channelId: string,
  ) {
    const channel = await guild.channels.fetch(channelId);

    if (!channel || channel.type !== ChannelType.GuildVoice || channel.parentId !== categoryId) {
      throw new AppError({
        code: 'SERVER_STATS_CHANNEL_INVALID',
        category: 'VALIDATION',
        message: 'Configured stats channel is invalid',
        userMessage: 'A configured stats channel is invalid.',
      });
    }

    const permissions = channel.permissionsFor(botMember);

    if (!permissions.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ManageChannels])) {
      throw new AppError({
        code: 'SERVER_STATS_PERMISSION_DENIED',
        category: 'PERMISSION',
        message: 'Missing server stats channel permissions',
        userMessage: `Aoi cannot manage <#${channel.id}>.`,
      });
    }

    return channel;
  }

  private validateSetupPermissions(botMember: GuildMember): void {
    if (
      !botMember.permissions.has([
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.Connect,
      ])
    ) {
      throw new AppError({
        code: 'SERVER_STATS_SETUP_PERMISSION_DENIED',
        category: 'PERMISSION',
        message: 'Missing server stats setup permissions',
        userMessage:
          'Aoi requires Manage Channels, View Channel, and Connect to set up statistics channels.',
      });
    }
  }

  private saveConfig(
    guildId: string,
    serverStats: ServerStatsConfig,
    actor: ConfigurationActor,
  ): ServerStatsConfig {
    const current = communityConfigSchema.parse(
      this.configuration.getModuleConfig(guildId, 'community').config,
    );

    const next = communityConfigSchema.parse({
      ...current,

      serverStats: serverStatsConfigSchema.parse(serverStats),
    });

    this.configuration.updateModuleConfig(
      guildId,
      'community',
      {
        config: next,
      },
      actor,
    );

    return next.serverStats;
  }
}
