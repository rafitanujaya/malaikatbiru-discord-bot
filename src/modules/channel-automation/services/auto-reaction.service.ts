import {
  ChannelType,
  DiscordAPIError,
  PermissionFlagsBits,
  RESTJSONErrorCodes,
  type Message,
} from 'discord.js';

import { env } from '../../../config/env.js';

import { logger } from '../../../infrastructure/logger/logger.js';

import { AppError } from '../../../shared/errors/app.error.js';

import { serializeError } from '../../../shared/utils/error.utils.js';

import type { AutoReactionConfig } from '../schemas/channel-automation-config.schema.js';

export class AutoReactionService {
  private readonly logger = logger.child({
    module: 'channel-automation',
    feature: 'auto-reaction',
  });

  private readonly processingMessages = new Set<string>();

  async execute(message: Message, config: AutoReactionConfig): Promise<void> {
    // Validate feature configuration.
    if (!config.enabled || config.emojis.length === 0) {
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

    // Prevent concurrent reaction processing.
    if (this.processingMessages.has(message.id)) {
      return;
    }

    this.processingMessages.add(message.id);

    try {
      const botUser = message.client.user;

      if (!botUser) {
        throw new AppError({
          code: 'AUTO_REACTION_CLIENT_NOT_READY',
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
          PermissionFlagsBits.AddReactions,
        ])
      ) {
        throw new AppError({
          code: 'AUTO_REACTION_PERMISSION_DENIED',
          category: 'PERMISSION',
          message: `Missing auto reaction permissions in channel ${message.channelId}`,
        });
      }

      // Deduplicate configured emojis.
      const emojis = [...new Set(config.emojis)];

      const successfulEmojis: string[] = [];
      const failedEmojis: string[] = [];

      // Execute reactions sequentially.
      for (const emoji of emojis) {
        try {
          await message.react(emoji);

          successfulEmojis.push(emoji);
        } catch (error: unknown) {
          if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownEmoji) {
            failedEmojis.push(emoji);

            this.logger.warn(
              {
                guildId: message.guildId,
                channelId: message.channelId,
                messageId: message.id,
                emoji,
                error: serializeError(error),
              },
              'Configured reaction emoji is unavailable',
            );

            continue;
          }

          throw new AppError({
            code: 'AUTO_REACTION_EXECUTION_FAILED',
            category: 'EXTERNAL_SERVICE',
            message: `Failed to add reaction to message ${message.id}`,
            cause: error,
          });
        }
      }

      // Log execution result.
      this.logger.debug(
        {
          guildId: message.guildId,
          channelId: message.channelId,
          messageId: message.id,
          successfulCount: successfulEmojis.length,
          failedCount: failedEmojis.length,
          successfulEmojis,
          failedEmojis,
        },
        'Auto reaction execution completed',
      );

      // Report partial or complete failure.
      if (failedEmojis.length > 0) {
        throw new AppError({
          code: 'AUTO_REACTION_EMOJI_FAILED',
          category: 'EXTERNAL_SERVICE',
          message: `Failed to add configured reactions: ${failedEmojis.join(', ')}`,
        });
      }
    } finally {
      this.processingMessages.delete(message.id);
    }
  }
}
