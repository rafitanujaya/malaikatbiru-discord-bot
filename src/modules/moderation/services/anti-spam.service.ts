import type { Message } from 'discord.js';

import { env } from '../../../config/env.js';
import { logger } from '../../../infrastructure/logger/logger.js';
import { serializeError } from '../../../shared/utils/error.utils.js';
import { MODERATION_MODULE_NAME } from '../constants/moderation.constants.js';
import { AntiSpamDetector } from '../detectors/anti-spam.detector.js';
import type { ModerationActionService } from './moderation-action.service.js';
import type { ModerationAuthorizationService } from './moderation-authorization.service.js';
import type { ModerationLogService } from './moderation-log.service.js';
import type { ModerationManagementService } from './moderation-management.service.js';

export class AntiSpamService {
  private readonly logger = logger.child({
    module: MODERATION_MODULE_NAME,
    feature: 'anti-spam',
  });

  private readonly detector = new AntiSpamDetector();

  constructor(
    private readonly management: ModerationManagementService,
    private readonly authorization: ModerationAuthorizationService,
    private readonly actions: ModerationActionService,
    private readonly logs: ModerationLogService,
  ) {}

  async handleMessage(message: Message): Promise<void> {
    if (
      !message.inGuild() ||
      message.guildId !== env.DISCORD_GUILD_ID ||
      message.author.bot ||
      message.webhookId ||
      message.system ||
      !message.member
    ) {
      return;
    }

    const config = this.management.getActiveConfig(message.guildId);

    if (!config?.antiSpam.enabled) {
      return;
    }

    const parentChannelId = message.channel.isThread()
      ? (message.channel.parentId ?? undefined)
      : undefined;

    const eligibility = this.authorization.authorizeAutomatic(
      message.member,
      message.channelId,
      'log',
      parentChannelId,
    );

    if (!eligibility.allowed) {
      return;
    }

    const key = `${message.guildId}:${message.author.id}`;

    const detection = this.detector.detect(
      key,
      message.id,
      message.content,
      config.antiSpam,
    );

    if (!detection.detected) {
      return;
    }

    const feature =
      detection.type === 'rate'
        ? 'Message rate spam'
        : 'Duplicate message spam';

    const reason =
      detection.type === 'rate'
        ? `Message rate threshold reached: ${detection.count} messages within ${detection.windowSeconds} seconds.`
        : `Duplicate message threshold reached: ${detection.count} identical messages within ${detection.windowSeconds} seconds.`;

    this.logger.info(
      {
        guildId: message.guildId,
        memberId: message.author.id,
        channelId: message.channelId,
        messageId: message.id,
        detectionType: detection.type,
        count: detection.count,
        windowSeconds: detection.windowSeconds,
      },
      'Spam activity detected',
    );

    const result = await this.actions.executeAutomatic(message.guild, {
      targetId: message.author.id,
      channelId: message.channelId,
      feature: 'antiSpam',
      reason,
      ...(parentChannelId ? { parentChannelId } : {}),
    });

    if (!result) {
      return;
    }

    if (result.action === 'log') {
      const currentConfig = this.management.getActiveConfig(message.guildId);

      if (!currentConfig?.antiSpam.enabled) {
        return;
      }

      await this.logs.publishSecurityAlert(
        message.guild,
        {
          feature,
          targetId: message.author.id,
          channelId: message.channelId,
          messageId: message.id,
          reason,
        },
        currentConfig.logging,
      );

      return;
    }

    if (result.deleteMessage) {
      await this.deleteSpamMessage(message);
    }
  }

  prune(): void {
    this.detector.prune();
  }

  stop(): void {
    this.detector.clear();
  }

  private async deleteSpamMessage(message: Message): Promise<void> {
    const config = message.guildId
      ? this.management.getActiveConfig(message.guildId)
      : undefined;

    if (
      !config?.antiSpam.enabled ||
      !config.antiSpam.deleteSpamMessages ||
      config.antiSpam.action === 'log'
    ) {
      return;
    }

    if (!message.deletable) {
      this.logger.debug(
        {
          guildId: message.guildId,
          channelId: message.channelId,
          messageId: message.id,
        },
        'Spam message is not deletable',
      );

      return;
    }

    try {
      await message.delete();

      this.logger.debug(
        {
          guildId: message.guildId,
          channelId: message.channelId,
          messageId: message.id,
        },
        'Spam message deleted',
      );
    } catch (error: unknown) {
      this.logger.warn(
        {
          guildId: message.guildId,
          channelId: message.channelId,
          messageId: message.id,
          error: serializeError(error),
        },
        'Failed to delete spam message',
      );
    }
  }
}