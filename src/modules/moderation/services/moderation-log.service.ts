import type { Guild } from 'discord.js';

import { logger } from '../../../infrastructure/logger/logger.js';
import type { ModerationCase } from '../../../infrastructure/database/schema/index.js';
import { AppError } from '../../../shared/errors/app.error.js';
import { MODERATION_MODULE_NAME } from '../constants/moderation.constants.js';
import type { ModerationLoggingConfig } from '../schemas/moderation-config.schema.js';
import { createModerationLogEmbed } from '../templates/moderation-log.template.js';
import { validateModerationLogChannel } from '../utils/moderation-channel.utils.js';
import {
  createSecurityAlertEmbed,
  type SecurityAlertInput,
} from '../templates/security-alert.template.js';

export class ModerationLogService {
  private readonly logger = logger.child({
    module: MODERATION_MODULE_NAME,
    feature: 'logging',
  });

  async publish(
    guild: Guild,
    moderationCase: ModerationCase,
    config: ModerationLoggingConfig,
  ): Promise<void> {
    if (!config.enabled || !config.channelId) {
      return;
    }

    if (moderationCase.guildId !== guild.id) {
      throw new AppError({
        code: 'MODERATION_LOG_GUILD_MISMATCH',
        category: 'VALIDATION',
        message: 'Moderation case belongs to another guild',
      });
    }

    if (moderationCase.status === 'pending') {
      return;
    }

    if (moderationCase.status !== 'completed' && !config.logFailedActions) {
      return;
    }

    const channel = await validateModerationLogChannel(
      guild,
      config.channelId,
    );

    const message = await channel.send({
      embeds: [createModerationLogEmbed(moderationCase)],
      allowedMentions: { parse: [] },
    });

    this.logger.debug(
      {
        guildId: guild.id,
        caseId: moderationCase.id,
        channelId: channel.id,
        messageId: message.id,
        status: moderationCase.status,
      },
      'Moderation log published',
    );
  }

  async publishSecurityAlert(
  guild: Guild,
  input: SecurityAlertInput,
  config: ModerationLoggingConfig,
): Promise<void> {
  if (!config.enabled || !config.channelId) {
    return;
  }

  const channel = await validateModerationLogChannel(
    guild,
    config.channelId,
  );

  const message = await channel.send({
    embeds: [createSecurityAlertEmbed(input)],
    allowedMentions: { parse: [] },
  });

  this.logger.debug(
    {
      guildId: guild.id,
      targetId: input.targetId,
      channelId: channel.id,
      messageId: message.id,
      feature: input.feature,
    },
    'Security alert published',
  );
}
}