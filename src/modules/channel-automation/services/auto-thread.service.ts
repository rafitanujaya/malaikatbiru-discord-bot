import { ChannelType, PermissionFlagsBits, type Message } from 'discord.js';

import { env } from '../../../config/env.js';

import { logger } from '../../../infrastructure/logger/logger.js';

import { AppError } from '../../../shared/errors/app.error.js';

import type { AutoThreadConfig } from '../schemas/channel-automation-config.schema.js';

import { createThreadName } from '../utils/thread-name.utils.js';

export class AutoThreadService {
  private readonly logger = logger.child({
    module: 'channel-automation',
    feature: 'auto-thread',
  });

  private readonly processingMessages = new Set<string>();

  async execute(message: Message, config: AutoThreadConfig): Promise<void> {
    // Validate feature configuration.
    if (!config.enabled) {
      return;
    }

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

    // Skip messages that already have a thread.
    if (message.hasThread) {
      return;
    }

    // Prevent concurrent thread creation.
    if (this.processingMessages.has(message.id)) {
      return;
    }

    this.processingMessages.add(message.id);

    try {
      const botUser = message.client.user;

      if (!botUser) {
        throw new AppError({
          code: 'AUTO_THREAD_CLIENT_NOT_READY',
          category: 'INTERNAL',
          message: 'Discord client is not ready',
        });
      }

      // Validate bot permissions.
      const permissions = message.channel.permissionsFor(botUser);

      if (
        !permissions?.has([
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.CreatePublicThreads,
        ])
      ) {
        throw new AppError({
          code: 'AUTO_THREAD_PERMISSION_DENIED',
          category: 'PERMISSION',
          message: `Missing auto thread permissions in channel ${message.channelId}`,
        });
      }

      // Retrieve the latest message before creating a thread.
      const latestMessage = await this.fetchMessage(message);

      // Prevent duplicate thread creation.
      if (latestMessage.hasThread) {
        this.logger.debug(
          {
            guildId: message.guildId,
            channelId: message.channelId,
            messageId: message.id,
          },
          'Auto thread skipped because message already has a thread',
        );

        return;
      }

      // Generate thread name using caption or member name.
      const displayName = latestMessage.member?.displayName ?? latestMessage.author.username;

      const threadName = createThreadName(latestMessage.content, displayName);

      // Create a public thread attached to the message.
      const thread = await this.createThread(latestMessage, threadName, config);

      // Log successful thread creation.
      this.logger.debug(
        {
          guildId: message.guildId,
          channelId: message.channelId,
          messageId: message.id,
          memberId: message.author.id,
          threadId: thread.id,
          autoArchiveDuration: config.autoArchiveDuration,
        },
        'Auto thread created successfully',
      );
    } finally {
      this.processingMessages.delete(message.id);
    }
  }

  private async fetchMessage(message: Message): Promise<Message> {
    try {
      return await message.fetch(true);
    } catch (error: unknown) {
      throw new AppError({
        code: 'AUTO_THREAD_MESSAGE_FETCH_FAILED',
        category: 'EXTERNAL_SERVICE',
        message: `Failed to retrieve message ${message.id}`,
        cause: error,
      });
    }
  }

  private async createThread(message: Message, name: string, config: AutoThreadConfig) {
    try {
      return await message.startThread({
        name,
        autoArchiveDuration: config.autoArchiveDuration,
        reason: 'Aoi Channel Automation',
      });
    } catch (error: unknown) {
      throw new AppError({
        code: 'AUTO_THREAD_CREATION_FAILED',
        category: 'EXTERNAL_SERVICE',
        message: `Failed to create thread for message ${message.id}`,
        cause: error,
      });
    }
  }
}
