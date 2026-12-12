import {
  ChannelType,
  DiscordAPIError,
  MessageType,
  RESTJSONErrorCodes,
  type Message,
  type PartialMessage,
} from 'discord.js';

import { env } from '../../../config/env.js';

import { logger } from '../../../infrastructure/logger/logger.js';

import { AppError } from '../../../shared/errors/app.error.js';

import { serializeError } from '../../../shared/utils/error.utils.js';

import type { ChannelRule } from '../schemas/channel-automation-config.schema.js';

import { validateContent } from '../validator/content.validator.js';

import { ChannelLock } from '../utils/channel-lock.utils.js';

import type { ChannelManagementService } from './channel-management.service.js';

import type { InvalidMessageService } from './invalid-message.service.js';

import type { AutoThreadService } from './auto-thread.service.js';

import type { AutoReactionService } from './auto-reaction.service.js';

import type { StickyMessageService } from './sticky-message.service.js';

type AutomationFeature = 'auto-thread' | 'auto-reaction' | 'sticky-message';

export class ChannelAutomationService {
  private readonly logger = logger.child({
    module: 'channel-automation',
  });

  private readonly messageLock = new ChannelLock();

  private readonly processingCreates = new Set<string>();

  constructor(
    private readonly management: ChannelManagementService,
    private readonly invalidMessageService: InvalidMessageService,
    private readonly autoThreadService: AutoThreadService,
    private readonly autoReactionService: AutoReactionService,
    private readonly stickyMessageService: StickyMessageService,
  ) {}

  async handleMessageCreate(message: Message): Promise<void> {
    // Validate message eligibility.
    if (!this.getActiveRule(message)) {
      return;
    }

    // Prevent concurrent duplicate create events.
    if (this.processingCreates.has(message.id)) {
      return;
    }

    this.processingCreates.add(message.id);

    try {
      await this.messageLock.run(message.id, async () => {
        const validatedMessage = await this.validateMessage(message);

        if (!validatedMessage) {
          return;
        }

        // Auto thread.
        const threadRule = this.getActiveRule(validatedMessage);

        if (threadRule?.autoThread.enabled) {
          await this.executeAutomation(validatedMessage, 'auto-thread', async () => {
            await this.autoThreadService.execute(validatedMessage, threadRule.autoThread);
          });
        }

        // Auto reaction.
        const reactionRule = this.getActiveRule(validatedMessage);

        if (reactionRule?.autoReaction.enabled) {
          await this.executeAutomation(validatedMessage, 'auto-reaction', async () => {
            await this.autoReactionService.execute(validatedMessage, reactionRule.autoReaction);
          });
        }

        // Sticky message.
        const stickyRule = this.getActiveRule(validatedMessage);

        if (stickyRule?.stickyMessage.enabled) {
          await this.executeAutomation(validatedMessage, 'sticky-message', async () => {
            await this.stickyMessageService.execute(validatedMessage);
          });
        }
      });
    } finally {
      this.processingCreates.delete(message.id);
    }
  }

  async handleMessageUpdate(message: Message | PartialMessage): Promise<void> {
    // Validate target guild.
    if (message.guildId !== env.DISCORD_GUILD_ID) {
      return;
    }

    // Only regular text channels are supported.
    if (message.channel.type !== ChannelType.GuildText) {
      return;
    }

    // Ignore known bot and webhook messages.
    if (message.author?.bot || message.webhookId) {
      return;
    }

    const rule = this.management.getActiveChannelRule(message.guildId, message.channelId);

    if (!rule || rule.contentValidation.mode === 'any') {
      return;
    }

    // Serialize create and update operations.
    await this.messageLock.run(message.id, async () => {
      // Retrieve current configuration after acquiring lock.
      const currentRule = this.management.getActiveChannelRule(
        env.DISCORD_GUILD_ID,
        message.channelId,
      );

      if (!currentRule || currentRule.contentValidation.mode === 'any') {
        return;
      }

      // Retrieve the latest complete message.
      const resolvedMessage = await this.fetchLatestMessage(message);

      if (!resolvedMessage) {
        return;
      }

      // Updated messages only require content validation.
      await this.validateMessage(resolvedMessage);
    });
  }

  private getActiveRule(message: Message): ChannelRule | undefined {
    if (!message.inGuild() || message.guildId !== env.DISCORD_GUILD_ID) {
      return undefined;
    }

    if (message.author.bot || message.webhookId !== null) {
      return undefined;
    }

    if (message.channel.type !== ChannelType.GuildText) {
      return undefined;
    }

    if (message.type !== MessageType.Default && message.type !== MessageType.Reply) {
      return undefined;
    }

    return this.management.getActiveChannelRule(message.guildId, message.channelId);
  }

  private async validateMessage(message: Message): Promise<Message | undefined> {
    const rule = this.getActiveRule(message);

    if (!rule) {
      return undefined;
    }

    const result = validateContent(message, rule.contentValidation);

    if (result.valid) {
      return message;
    }

    // Retrieve current content before deleting.
    const latestMessage = await this.fetchLatestMessage(message);

    if (!latestMessage) {
      return undefined;
    }

    const latestRule = this.getActiveRule(latestMessage);

    if (!latestRule) {
      return undefined;
    }

    const latestResult = validateContent(latestMessage, latestRule.contentValidation);

    if (latestResult.valid) {
      return latestMessage;
    }

    await this.invalidMessageService.handle(
      latestMessage,
      latestResult.reason,
      latestRule.invalidMessage,
    );

    return undefined;
  }

  private async fetchLatestMessage(
    message: Message | PartialMessage,
  ): Promise<Message | undefined> {
    try {
      return await message.fetch(true);
    } catch (error: unknown) {
      // Message may have already been deleted.
      if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownMessage) {
        this.logger.debug(
          {
            guildId: message.guildId,
            channelId: message.channelId,
            messageId: message.id,
          },
          'Message validation skipped because message no longer exists',
        );

        return undefined;
      }

      throw new AppError({
        code: 'CHANNEL_AUTOMATION_MESSAGE_FETCH_FAILED',
        category: 'EXTERNAL_SERVICE',
        message: `Failed to retrieve message ${message.id}`,
        cause: error,
      });
    }
  }

  private async executeAutomation(
    message: Message,
    feature: AutomationFeature,
    execute: () => Promise<void>,
  ): Promise<void> {
    try {
      await execute();
    } catch (error: unknown) {
      this.logger.error(
        {
          guildId: message.guildId,
          channelId: message.channelId,
          messageId: message.id,
          feature,
          error: serializeError(error),
        },
        'Channel automation execution failed',
      );
    }
  }
}
