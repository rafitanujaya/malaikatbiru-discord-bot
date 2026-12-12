import {
  ChannelType,
  DiscordAPIError,
  RESTJSONErrorCodes,
  type Client,
  type VoiceChannel,
} from 'discord.js';

import { env } from '../../../config/env.js';

import { logger } from '../../../infrastructure/logger/logger.js';

import type { ExecutionTracker } from '../../../core/lifecycle/execution-tracker.js';

import type { AppDatabase } from '../../../infrastructure/database/database.js';

import { AppError } from '../../../shared/errors/app.error.js';

import { serializeError } from '../../../shared/utils/error.utils.js';

import type { KeyedLock } from '../../../shared/utils/keyed-lock.utils.js';

import { VoiceChannelStateRepository } from '../repositories/voice-channel-state.repository.js';

import type { VoiceManagementService } from './voice-management.service.js';

const MILLISECONDS_PER_SECOND = 1000;

type CleanupTask = {
  readonly timer: NodeJS.Timeout;
  readonly executeAt: number;
};

export class VoiceCleanupService {
  private readonly logger = logger.child({
    module: 'voice',
    feature: 'cleanup',
  });

  private readonly repository: VoiceChannelStateRepository;

  private readonly cleanupTasks = new Map<string, CleanupTask>();

  private stopped = false;

  constructor(
    private readonly client: Client,
    private readonly management: VoiceManagementService,
    db: AppDatabase,
    private readonly lock: KeyedLock,
    private readonly tracker: ExecutionTracker,
  ) {
    this.repository = new VoiceChannelStateRepository(db);
  }

  async handleOccupancyChange(channel: VoiceChannel): Promise<void> {
    if (this.stopped || channel.guildId !== env.DISCORD_GUILD_ID) {
      return;
    }

    await this.lock.run(channel.id, async () => {
      if (this.stopped || !channel.guild.available) {
        return;
      }

      await this.reconcileChannel(channel);
    });
  }

  async recover(): Promise<void> {
    if (this.stopped || !this.client.isReady()) {
      return;
    }

    const guildId = env.DISCORD_GUILD_ID;

    const guild = this.client.guilds.cache.get(guildId);

    if (!guild?.available) {
      return;
    }

    const states = this.repository.findByGuildId(guildId);

    let failedCount = 0;

    for (const state of states) {
      try {
        await this.lock.run(state.channelId, async () => {
          if (this.stopped || !guild.available) {
            return;
          }

          const channel = await this.fetchManagedChannel(state.channelId);

          if (!channel) {
            return;
          }

          await this.reconcileChannel(channel);
        });
      } catch (error: unknown) {
        failedCount++;

        this.logger.warn(
          {
            guildId,
            channelId: state.channelId,
            error: serializeError(error),
          },
          'Temporary voice channel recovery failed',
        );
      }
    }

    this.logger.debug(
      {
        guildId,
        stateCount: states.length,
        failedCount,
        pendingCleanupCount: this.cleanupTasks.size,
      },
      'Temporary voice channel recovery completed',
    );
  }

  private async reconcileChannel(channel: VoiceChannel): Promise<void> {
    const state = this.repository.findById(channel.guildId, channel.id);

    // Never manage channels without persisted runtime state.
    if (!state) {
      this.cancelCleanup(channel.id);

      return;
    }

    // Prevent cleanup of configured permanent resources.
    this.validateCleanupTarget(channel);

    // Cancel cleanup when the room becomes occupied.
    if (channel.members.size > 0) {
      this.cancelCleanup(channel.id);

      if (state.emptySince !== null) {
        this.repository.update(channel.guildId, channel.id, {
          emptySince: null,
        });
      }

      return;
    }

    // Preserve the original empty timestamp.
    const emptySince = state.emptySince ?? new Date();

    if (state.emptySince === null) {
      this.repository.update(channel.guildId, channel.id, {
        emptySince,
      });
    }

    const config = this.management.getConfig(channel.guildId);

    const executeAt = emptySince.getTime() + config.cleanupDelaySeconds * MILLISECONDS_PER_SECOND;

    this.scheduleCleanup(channel.id, executeAt);
  }

  private scheduleCleanup(channelId: string, executeAt: number): void {
    if (this.stopped) {
      return;
    }

    const existingTask = this.cleanupTasks.get(channelId);

    // Avoid resetting an existing cleanup countdown.
    if (existingTask?.executeAt === executeAt) {
      return;
    }

    this.cancelCleanup(channelId);

    const delayMs = Math.max(0, executeAt - Date.now());

    const timer = setTimeout(() => {
      const currentTask = this.cleanupTasks.get(channelId);

      // Ignore replaced or cancelled timers.
      if (currentTask?.timer !== timer) {
        return;
      }

      this.cleanupTasks.delete(channelId);

      void this.tracker
        .run(async () => {
          await this.lock.run(channelId, async () => {
            await this.cleanupChannel(channelId);
          });
        })
        .catch((error: unknown) => {
          this.logger.error(
            {
              channelId,
              error: serializeError(error),
            },
            'Temporary voice channel cleanup failed',
          );
        });
    }, delayMs);

    timer.unref();

    this.cleanupTasks.set(channelId, {
      timer,
      executeAt,
    });

    this.logger.debug(
      {
        channelId,
        delayMs,
      },
      'Temporary voice channel cleanup scheduled',
    );
  }

  private async cleanupChannel(channelId: string): Promise<void> {
    if (this.stopped || !this.client.isReady()) {
      return;
    }

    const guildId = env.DISCORD_GUILD_ID;

    const guild = this.client.guilds.cache.get(guildId);

    if (!guild?.available) {
      return;
    }

    const state = this.repository.findById(guildId, channelId);

    if (!state) {
      return;
    }

    const channel = await this.fetchManagedChannel(channelId);

    if (!channel || !guild.available) {
      return;
    }

    this.validateCleanupTarget(channel);

    // Revalidate occupancy before any deletion.
    if (channel.members.size > 0) {
      await this.reconcileChannel(channel);

      return;
    }

    // Read current state and cleanup settings.
    const currentState = this.repository.findById(guildId, channelId);

    if (!currentState) {
      return;
    }

    if (!currentState.emptySince) {
      await this.reconcileChannel(channel);

      return;
    }

    const config = this.management.getConfig(guildId);

    const executeAt =
      currentState.emptySince.getTime() + config.cleanupDelaySeconds * MILLISECONDS_PER_SECOND;

    // Respect configuration changes during the countdown.
    if (Date.now() < executeAt) {
      this.scheduleCleanup(channelId, executeAt);

      return;
    }

    try {
      await channel.delete('Aoi temporary voice channel cleanup');
    } catch (error: unknown) {
      if (!(error instanceof DiscordAPIError) || error.code !== RESTJSONErrorCodes.UnknownChannel) {
        throw new AppError({
          code: 'VOICE_CHANNEL_CLEANUP_FAILED',
          category: 'EXTERNAL_SERVICE',
          message: `Failed to delete temporary voice channel ${channelId}`,
          cause: error,
        });
      }
    }

    // Remove state only after Discord deletion succeeds
    // or the channel is confirmed missing.
    this.repository.delete(guildId, channelId);

    this.cancelCleanup(channelId);

    this.logger.info(
      {
        guildId,
        channelId,
        ownerId: currentState.ownerId,
      },
      'Empty temporary voice channel removed',
    );
  }

  private async fetchManagedChannel(channelId: string): Promise<VoiceChannel | undefined> {
    const guildId = env.DISCORD_GUILD_ID;

    if (!this.repository.findById(guildId, channelId)) {
      this.cancelCleanup(channelId);

      return undefined;
    }

    try {
      const channel = await this.client.channels.fetch(channelId, {
        force: true,
      });

      if (!channel || channel.type !== ChannelType.GuildVoice || channel.guildId !== guildId) {
        this.logger.warn(
          {
            guildId,
            channelId,
          },
          'Voice recovery skipped because channel type or guild is invalid',
        );

        return undefined;
      }

      return channel;
    } catch (error: unknown) {
      if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownChannel) {
        this.repository.delete(guildId, channelId);

        this.cancelCleanup(channelId);

        this.logger.info(
          {
            guildId,
            channelId,
          },
          'Runtime state removed for deleted voice channel',
        );

        return undefined;
      }

      throw new AppError({
        code: 'VOICE_CHANNEL_FETCH_FAILED',
        category: 'EXTERNAL_SERVICE',
        message: `Failed to retrieve voice channel ${channelId}`,
        cause: error,
      });
    }
  }

  private validateCleanupTarget(channel: VoiceChannel): void {
    const config = this.management.getConfig(channel.guildId);

    if (channel.id === config.triggerChannelId) {
      throw new AppError({
        code: 'VOICE_PROTECTED_CHANNEL',
        category: 'CONFLICT',
        message: 'Cannot delete the configured voice trigger channel',
      });
    }
  }

  private cancelCleanup(channelId: string): void {
    const task = this.cleanupTasks.get(channelId);

    if (!task) {
      return;
    }

    clearTimeout(task.timer);

    this.cleanupTasks.delete(channelId);
  }

  stop(): void {
    if (this.stopped) {
      return;
    }

    this.stopped = true;

    const pendingCleanupCount = this.cleanupTasks.size;

    for (const task of this.cleanupTasks.values()) {
      clearTimeout(task.timer);
    }

    this.cleanupTasks.clear();

    this.logger.debug(
      {
        pendingCleanupCount,
      },
      'Voice cleanup timers stopped',
    );
  }
}
