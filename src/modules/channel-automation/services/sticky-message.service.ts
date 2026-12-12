import {
  ChannelType,
  DiscordAPIError,
  PermissionFlagsBits,
  RESTJSONErrorCodes,
  type Client,
  type Message,
  type TextChannel,
} from 'discord.js';

import { env } from '../../../config/env.js';

import { logger } from '../../../infrastructure/logger/logger.js';

import type { AppDatabase } from '../../../infrastructure/database/database.js';

import type { ChannelAutomationState } from '../../../infrastructure/database/schema/index.js';

import { AppError } from '../../../shared/errors/app.error.js';

import { serializeError } from '../../../shared/utils/error.utils.js';

import { ChannelAutomationStateRepository } from '../repositores/channel-automation-state.repository.js';
import { createStickyMessage } from '../templates/sticky-message.template.js';
import { ChannelLock } from '../utils/channel-lock.utils.js';
import { shouldRefreshSticky } from '../utils/sticky-trigger.utils.js';
import type { ChannelManagementService } from './channel-management.service.js';

export class StickyMessageService {
  private readonly logger = logger.child({
    module: 'channel-automation',
    feature: 'sticky-message',
  });

  private readonly lock = new ChannelLock();

  private readonly repository: ChannelAutomationStateRepository;

  constructor(
    private readonly client: Client,
    private readonly management: ChannelManagementService,
    private readonly db: AppDatabase,
  ) {
    this.repository = new ChannelAutomationStateRepository(db);
  }

  async execute(message: Message): Promise<void> {
    // Validate guild context and target guild.
    if (!message.inGuild() || message.guildId !== env.DISCORD_GUILD_ID) {
      return;
    }

    // Only regular text channels are supported.
    if (message.channel.type !== ChannelType.GuildText) {
      return;
    }

    // Ignore bot and webhook messages.
    if (message.author.bot || message.webhookId !== null) {
      return;
    }

    const channel = message.channel;

    // Serialize sticky operations within the same channel.
    await this.lock.run(channel.id, async () => {
      const rule = this.management.getActiveChannelRule(channel.guildId, channel.id);

      if (!rule?.stickyMessage.enabled || !rule.stickyMessage.message) {
        return;
      }

      // Atomically increment the message counter.
      const state = this.repository.incrementMessageCount(channel.guildId, channel.id);

      // Evaluate message threshold and cooldown.
      if (!shouldRefreshSticky(state, rule.stickyMessage)) {
        return;
      }

      await this.publishSticky(channel, rule.stickyMessage.message, state);
    });
  }

  async refresh(channel: TextChannel): Promise<void> {
    if (channel.guildId !== env.DISCORD_GUILD_ID) {
      return;
    }

    await this.lock.run(channel.id, async () => {
      const rule = this.management.getActiveChannelRule(channel.guildId, channel.id);

      if (!rule?.stickyMessage.enabled || !rule.stickyMessage.message) {
        return;
      }

      // Initialize and retrieve state atomically.
      const state = this.db.transaction((tx) => {
        const repository = new ChannelAutomationStateRepository(tx);

        repository.ensure(channel.guildId, channel.id);

        const currentState = repository.findById(channel.guildId, channel.id);

        if (!currentState) {
          throw new AppError({
            code: 'STICKY_STATE_NOT_FOUND',
            category: 'NOT_FOUND',
            message: `Sticky message state is unavailable for channel ${channel.id}`,
          });
        }

        return currentState;
      });

      // Discord API operations run outside the transaction.
      await this.publishSticky(channel, rule.stickyMessage.message, state);
    });
  }

  async remove(channel: TextChannel): Promise<void> {
    if (channel.guildId !== env.DISCORD_GUILD_ID) {
      return;
    }

    await this.lock.run(channel.id, async () => {
      const state = this.repository.findById(channel.guildId, channel.id);

      if (!state) {
        return;
      }

      // Remove the existing sticky before deleting its state.
      if (state.stickyMessageId) {
        await this.deleteOwnedMessage(channel, state.stickyMessageId);
      }

      this.repository.delete(channel.guildId, channel.id);

      this.logger.info(
        {
          guildId: channel.guildId,
          channelId: channel.id,
          messageId: state.stickyMessageId,
        },
        'Sticky message state removed',
      );
    });
  }

  async recover(): Promise<void> {
    if (!this.client.isReady()) {
      return;
    }

    const guildId = env.DISCORD_GUILD_ID;

    if (!this.management.isModuleEnabled(guildId)) {
      return;
    }

    const states = this.repository.findByGuildId(guildId);

    for (const state of states) {
      try {
        await this.lock.run(state.channelId, async () => {
          await this.recoverChannel(guildId, state.channelId);
        });
      } catch (error: unknown) {
        this.logger.warn(
          {
            guildId,
            channelId: state.channelId,
            error: serializeError(error),
          },
          'Sticky message recovery failed',
        );
      }
    }

    this.logger.debug(
      {
        guildId,
        stateCount: states.length,
      },
      'Sticky message recovery completed',
    );
  }

  private async recoverChannel(guildId: string, channelId: string): Promise<void> {
    // Retrieve the latest runtime state.
    const state = this.repository.findById(guildId, channelId);

    if (!state) {
      return;
    }

    // Retrieve and validate the target channel.
    let channel;

    try {
      channel = await this.client.channels.fetch(channelId, {
        force: true,
        cache: false,
      });
    } catch (error: unknown) {
      if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownChannel) {
        this.repository.delete(guildId, channelId);

        this.logger.info(
          {
            guildId,
            channelId,
          },
          'Sticky state removed for deleted channel',
        );

        return;
      }

      throw new AppError({
        code: 'STICKY_CHANNEL_FETCH_FAILED',
        category: 'EXTERNAL_SERVICE',
        message: `Failed to retrieve sticky channel ${channelId}`,
        cause: error,
      });
    }

    if (!channel || channel.type !== ChannelType.GuildText || channel.guildId !== guildId) {
      return;
    }

    const rule = this.management.getActiveChannelRule(guildId, channelId);

    if (!rule?.stickyMessage.enabled) {
      return;
    }

    if (!state.stickyMessageId) {
      return;
    }

    // Verify the persisted sticky message.
    try {
      const message = await channel.messages.fetch({
        message: state.stickyMessageId,
        force: true,
        cache: false,
      });

      if (message.author.id !== this.client.user?.id) {
        this.repository.clearSticky(guildId, channelId);

        this.logger.warn(
          {
            guildId,
            channelId,
            messageId: state.stickyMessageId,
          },
          'Sticky state cleared because message ownership is invalid',
        );
      }
    } catch (error: unknown) {
      if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownMessage) {
        this.repository.clearSticky(guildId, channelId);

        this.logger.info(
          {
            guildId,
            channelId,
            messageId: state.stickyMessageId,
          },
          'Missing sticky message state cleared',
        );

        return;
      }

      throw new AppError({
        code: 'STICKY_MESSAGE_RECOVERY_FAILED',
        category: 'EXTERNAL_SERVICE',
        message: `Failed to recover sticky message in channel ${channelId}`,
        cause: error,
      });
    }
  }

  private async publishSticky(
    channel: TextChannel,
    content: string,
    state: ChannelAutomationState,
  ): Promise<void> {
    // Validate bot permissions.
    this.validatePermissions(channel);

    const previousMessageId = state.stickyMessageId;

    // Publish the new sticky message.
    const message = await this.sendSticky(channel, content);

    try {
      // Persist publication state using an atomic upsert.
      this.repository.markStickyPublished(
        channel.guildId,
        channel.id,
        message.id,
        message.createdAt,
      );
    } catch (error: unknown) {
      // Compensate for a failed database operation.
      try {
        await this.deleteOwnedMessage(channel, message.id);
      } catch (cleanupError: unknown) {
        this.logger.error(
          {
            guildId: channel.guildId,
            channelId: channel.id,
            messageId: message.id,
            error: serializeError(cleanupError),
          },
          'Failed to compensate sticky message publication',
        );
      }

      throw new AppError({
        code: 'STICKY_STATE_PERSISTENCE_FAILED',
        category: 'INTERNAL',
        message: `Failed to persist sticky message state for channel ${channel.id}`,
        cause: error,
      });
    }

    // Remove the previous sticky after successful persistence.
    if (previousMessageId && previousMessageId !== message.id) {
      try {
        await this.deleteOwnedMessage(channel, previousMessageId);
      } catch (error: unknown) {
        this.logger.warn(
          {
            guildId: channel.guildId,
            channelId: channel.id,
            previousMessageId,
            currentMessageId: message.id,
            error: serializeError(error),
          },
          'Failed to delete previous sticky message',
        );
      }
    }

    this.logger.debug(
      {
        guildId: channel.guildId,
        channelId: channel.id,
        messageId: message.id,
        previousMessageId,
        messageCount: state.stickyMessageCount,
      },
      'Sticky message published successfully',
    );
  }

  private async sendSticky(channel: TextChannel, content: string): Promise<Message> {
    try {
      return await channel.send(createStickyMessage(content));
    } catch (error: unknown) {
      throw new AppError({
        code: 'STICKY_MESSAGE_PUBLICATION_FAILED',
        category: 'EXTERNAL_SERVICE',
        message: `Failed to publish sticky message in channel ${channel.id}`,
        cause: error,
      });
    }
  }

  private validatePermissions(channel: TextChannel): void {
    const botUser = this.client.user;

    if (!botUser) {
      throw new AppError({
        code: 'STICKY_CLIENT_NOT_READY',
        category: 'INTERNAL',
        message: 'Discord client is not ready',
      });
    }

    const permissions = channel.permissionsFor(botUser);

    if (
      !permissions?.has([
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.EmbedLinks,
      ])
    ) {
      throw new AppError({
        code: 'STICKY_PERMISSION_DENIED',
        category: 'PERMISSION',
        message: `Missing sticky message permissions in channel ${channel.id}`,
      });
    }
  }

  private async deleteOwnedMessage(channel: TextChannel, messageId: string): Promise<void> {
    const botUser = this.client.user;

    if (!botUser) {
      throw new AppError({
        code: 'STICKY_CLIENT_NOT_READY',
        category: 'INTERNAL',
        message: 'Discord client is not ready',
      });
    }

    try {
      const message = await channel.messages.fetch({
        message: messageId,
        force: true,
        cache: false,
      });

      // Prevent deletion of messages not owned by Aoi.
      if (message.author.id !== botUser.id || message.channelId !== channel.id) {
        throw new AppError({
          code: 'STICKY_MESSAGE_OWNERSHIP_INVALID',
          category: 'PERMISSION',
          message: `Refusing to delete message ${messageId} not owned by Aoi`,
        });
      }

      await message.delete();
    } catch (error: unknown) {
      // Message may already have been deleted.
      if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownMessage) {
        return;
      }

      // Preserve existing application errors.
      if (error instanceof AppError) {
        throw error;
      }

      throw new AppError({
        code: 'STICKY_MESSAGE_DELETION_FAILED',
        category: 'EXTERNAL_SERVICE',
        message: `Failed to delete sticky message ${messageId}`,
        cause: error,
      });
    }
  }
}
