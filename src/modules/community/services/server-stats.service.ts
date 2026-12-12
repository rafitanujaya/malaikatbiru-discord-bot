import { ChannelType, PermissionFlagsBits, type Client, type Guild } from 'discord.js';

import { env } from '../../../config/env.js';

import { logger } from '../../../infrastructure/logger/logger.js';

import { AppError } from '../../../shared/errors/app.error.js';

import { serializeError } from '../../../shared/utils/error.utils.js';

import type { ConfigurationService } from '../../configurations/services/configuration.service.js';

import { communityConfigSchema } from '../schemas/community-config.schema.js';

import {
  createAdventurersChannelName,
  createBotsChannelName,
  type ServerStatsSnapshot,
} from '../templates/server-stats.template.js';

type CounterUpdateResult = 'updated' | 'unchanged' | 'skipped' | 'failed';

export class ServerStatsService {
  private readonly logger = logger.child({
    module: 'community',
    feature: 'server-stats',
  });

  constructor(
    private readonly client: Client,
    private readonly configuration: ConfigurationService,
  ) {}

  async update(): Promise<void> {
    const guildId = env.DISCORD_GUILD_ID;

    // Skip when Discord client is unavailable
    if (!this.client.isReady()) {
      return;
    }

    const moduleConfig = this.configuration.getModuleConfig(guildId, 'community');

    // Validate master module state
    if (!moduleConfig.enabled) {
      return;
    }

    const result = communityConfigSchema.safeParse(moduleConfig.config);

    if (!result.success) {
      throw new AppError({
        code: 'INVALID_COMMUNITY_CONFIG',
        category: 'VALIDATION',
        message: 'Stored community configuration is invalid',
        cause: result.error,
      });
    }

    const config = result.data.serverStats;

    // Validate server stats state
    if (
      !config.enabled ||
      !config.categoryId ||
      !config.adventurersChannelId ||
      !config.botsChannelId
    ) {
      return;
    }

    const startedAt = performance.now();

    // Retrieve target guild
    const guild = this.client.guilds.cache.get(guildId);

    if (!guild || !guild.available) {
      throw new AppError({
        code: 'SERVER_STATS_GUILD_UNAVAILABLE',
        category: 'NOT_FOUND',
        message: 'Server stats guild is unavailable',
      });
    }

    // Validate statistics category
    const category = await guild.channels.fetch(config.categoryId);

    if (!category || category.type !== ChannelType.GuildCategory || category.guildId !== guild.id) {
      throw new AppError({
        code: 'SERVER_STATS_CATEGORY_INVALID',
        category: 'VALIDATION',
        message: 'Configured server stats category is invalid',
      });
    }

    // Collect current statistics
    const stats = await this.collectStatistics(guild);

    // Update Adventurers counter
    const adventurersResult = await this.updateCounter(
      guild,
      config.categoryId,
      config.adventurersChannelId,
      createAdventurersChannelName(stats.adventurers),
    );

    // Update Bots counter independently
    const botsResult = await this.updateCounter(
      guild,
      config.categoryId,
      config.botsChannelId,
      createBotsChannelName(stats.bots),
    );

    const results = [adventurersResult, botsResult];

    const details = {
      guildId,
      adventurers: stats.adventurers,
      bots: stats.bots,
      updated: results.filter((value) => value === 'updated').length,
      unchanged: results.filter((value) => value === 'unchanged').length,
      skipped: results.filter((value) => value === 'skipped').length,
      failed: results.filter((value) => value === 'failed').length,
      durationMs: Math.round(performance.now() - startedAt),
    };

    if (details.failed > 0) {
      this.logger.warn(details, 'Server stats update completed with errors');
    } else {
      this.logger.debug(details, 'Server stats update completed');
    }
  }

  private async collectStatistics(guild: Guild): Promise<ServerStatsSnapshot> {
    const members = await guild.members.fetch({
      withPresences: false,
      time: 30_000,
    });

    // Avoid publishing potentially incomplete statistics
    if (members.size !== guild.memberCount) {
      throw new AppError({
        code: 'SERVER_STATS_MEMBER_COUNT_MISMATCH',
        category: 'EXTERNAL_SERVICE',
        message: 'Retrieved member count differs from guild member count',
      });
    }

    let adventurers = 0;
    let bots = 0;

    for (const member of members.values()) {
      if (member.user.bot) {
        bots++;
      } else {
        adventurers++;
      }
    }

    return {
      adventurers,
      bots,
    };
  }

  private async updateCounter(
    guild: Guild,
    categoryId: string,
    channelId: string,
    desiredName: string,
  ): Promise<CounterUpdateResult> {
    try {
      if (!this.isCounterActive(guild.id, categoryId, channelId)) {
        return 'skipped';
      }

      const channel = await guild.channels.fetch(channelId);

      if (
        !channel ||
        channel.type !== ChannelType.GuildVoice ||
        channel.guildId !== guild.id ||
        channel.parentId !== categoryId
      ) {
        throw new AppError({
          code: 'SERVER_STATS_CHANNEL_INVALID',
          category: 'VALIDATION',
          message: 'Configured statistics channel is invalid',
        });
      }

      // Skip unnecessary channel rename
      if (channel.name === desiredName) {
        return 'unchanged';
      }

      const botMember = guild.members.me ?? (await guild.members.fetchMe());

      const permissions = channel.permissionsFor(botMember);

      if (!permissions.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ManageChannels])) {
        throw new AppError({
          code: 'SERVER_STATS_PERMISSION_DENIED',
          category: 'PERMISSION',
          message: 'Bot lacks required statistics channel permissions',
        });
      }

      // Recheck configuration after asynchronous operations
      if (!this.isCounterActive(guild.id, categoryId, channelId)) {
        return 'skipped';
      }

      const previousName = channel.name;

      await channel.setName(desiredName, 'Aoi scheduled server statistics update');

      this.logger.info(
        {
          guildId: guild.id,
          channelId,
          previousName,
          currentName: desiredName,
        },
        'Server stats channel updated',
      );

      return 'updated';
    } catch (error: unknown) {
      this.logger.error(
        {
          guildId: guild.id,
          channelId,
          desiredName,
          error: serializeError(error),
        },
        'Server stats counter update failed',
      );

      return 'failed';
    }
  }

  private isCounterActive(guildId: string, categoryId: string, channelId: string): boolean {
    const moduleConfig = this.configuration.getModuleConfig(guildId, 'community');

    if (!moduleConfig.enabled) {
      return false;
    }

    const config = communityConfigSchema.parse(moduleConfig.config).serverStats;

    return (
      config.enabled &&
      config.categoryId === categoryId &&
      (config.adventurersChannelId === channelId || config.botsChannelId === channelId)
    );
  }
}
