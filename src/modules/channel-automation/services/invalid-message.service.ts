import { ChannelType, DiscordAPIError, RESTJSONErrorCodes, type Message } from 'discord.js';

import { env } from '../../../config/env.js';

import { logger } from '../../../infrastructure/logger/logger.js';

import { AppError } from '../../../shared/errors/app.error.js';

import { serializeError } from '../../../shared/utils/error.utils.js';

import type { InvalidMessageConfig } from '../schemas/channel-automation-config.schema.js';

import { createInvalidMessageNotification } from '../templates/invalid-message.template.js';

import type { ContentValidationFailure } from '../validator/content.validator.js';
import type { ExecutionTracker } from '../../../core/lifecycle/execution-tracker.js';

const MILLISECONDS_PER_SECOND = 1000;

export class InvalidMessageService {
  private readonly logger = logger.child({
    module: 'channel-automation',
    feature: 'invalid-message',
  });

  private readonly notificationTimers = new Map<string, NodeJS.Timeout>();

  private stopped = false;

  constructor(private readonly tracker: ExecutionTracker) {}

  async handle(
    message: Message,
    reason: ContentValidationFailure,
    config: InvalidMessageConfig,
  ): Promise<void> {
    // Validate service lifecycle.
    if (this.stopped) {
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

    // Validate message deletion permission.
    if (!message.deletable) {
      throw new AppError({
        code: 'INVALID_MESSAGE_PERMISSION_DENIED',
        category: 'PERMISSION',
        message: `Cannot delete invalid message ${message.id}`,
      });
    }

    // Delete invalid message.
    try {
      await message.delete();
    } catch (error: unknown) {
      if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownMessage) {
        return;
      }

      throw new AppError({
        code: 'INVALID_MESSAGE_DELETION_FAILED',
        category: 'EXTERNAL_SERVICE',
        message: `Failed to delete invalid message ${message.id}`,
        cause: error,
      });
    }

    this.logger.debug(
      {
        guildId: message.guildId,
        channelId: message.channelId,
        messageId: message.id,
        memberId: message.author.id,
        reason,
      },
      'Invalid message deleted',
    );

    // Skip notification when disabled.
    if (!config.notify || this.stopped) {
      return;
    }

    // Send temporary notification.
    try {
      const notification = await message.channel.send(
        createInvalidMessageNotification(
          message.author.id,
          reason,
          config.notificationDurationSeconds,
        ),
      );

      this.scheduleNotificationCleanup(notification, config.notificationDurationSeconds);

      this.logger.debug(
        {
          guildId: message.guildId,
          channelId: message.channelId,
          memberId: message.author.id,
          notificationId: notification.id,
          durationSeconds: config.notificationDurationSeconds,
        },
        'Invalid message notification sent',
      );
    } catch (error: unknown) {
      // Notification failure must not invalidate
      // the successful message deletion.
      this.logger.warn(
        {
          guildId: message.guildId,
          channelId: message.channelId,
          messageId: message.id,
          memberId: message.author.id,
          error: serializeError(error),
        },
        'Failed to send invalid message notification',
      );
    }
  }

  private scheduleNotificationCleanup(notification: Message, durationSeconds: number): void {
    if (this.stopped) {
      return;
    }

    const timer = setTimeout(() => {
      void this.tracker
        .run(async () => {
          this.notificationTimers.delete(notification.id);

          await this.deleteNotification(notification);
        })
        .catch((error: unknown) => {
          this.logger.error(
            {
              guildId: notification.guildId,
              channelId: notification.channelId,
              notificationId: notification.id,
              error: serializeError(error),
            },
            'Notification cleanup execution failed',
          );
        });
    }, durationSeconds * MILLISECONDS_PER_SECOND);

    timer.unref();

    this.notificationTimers.set(notification.id, timer);
  }

  private async deleteNotification(notification: Message): Promise<void> {
    try {
      await notification.delete();

      this.logger.debug(
        {
          guildId: notification.guildId,
          channelId: notification.channelId,
          notificationId: notification.id,
        },
        'Invalid message notification deleted',
      );
    } catch (error: unknown) {
      // Notification may have been deleted manually.
      if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownMessage) {
        return;
      }

      this.logger.warn(
        {
          guildId: notification.guildId,
          channelId: notification.channelId,
          notificationId: notification.id,
          error: serializeError(error),
        },
        'Failed to delete invalid message notification',
      );
    }
  }

  stop(): void {
    if (this.stopped) {
      return;
    }

    this.stopped = true;

    const pendingNotifications = this.notificationTimers.size;

    for (const timer of this.notificationTimers.values()) {
      clearTimeout(timer);
    }

    this.notificationTimers.clear();

    this.logger.debug(
      {
        pendingNotifications,
      },
      'Invalid message notification timers stopped',
    );
  }
}
