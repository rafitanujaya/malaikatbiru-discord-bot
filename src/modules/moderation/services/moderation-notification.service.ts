import {
  DiscordAPIError,
  RESTJSONErrorCodes,
  type Guild,
} from 'discord.js';

import { logger } from '../../../infrastructure/logger/logger.js';
import type { ModerationCase } from '../../../infrastructure/database/schema/index.js';
import { AppError } from '../../../shared/errors/app.error.js';
import { MODERATION_MODULE_NAME } from '../constants/moderation.constants.js';
import type { ModerationNotificationConfig } from '../schemas/moderation-config.schema.js';
import { createModerationNotificationEmbed } from '../templates/moderation-notification.template.js';

export class ModerationNotificationService {
  private readonly logger = logger.child({
    module: MODERATION_MODULE_NAME,
    feature: 'notification',
  });

  async notify(
    guild: Guild,
    moderationCase: ModerationCase,
    config: ModerationNotificationConfig,
  ): Promise<void> {
    if (!config.notifyMember || moderationCase.status !== 'completed') {
      return;
    }

    if (moderationCase.guildId !== guild.id) {
      throw new AppError({
        code: 'MODERATION_NOTIFICATION_GUILD_MISMATCH',
        category: 'VALIDATION',
        message: 'Moderation case belongs to another guild',
      });
    }

    try {
      const user = await guild.client.users.fetch(moderationCase.targetId);

      if (user.bot) {
        return;
      }

      await user.send({
        embeds: [
          createModerationNotificationEmbed(guild.name, moderationCase),
        ],
        allowedMentions: {
          parse: [],
        },
      });

      this.logger.debug(
        {
          guildId: guild.id,
          caseId: moderationCase.id,
          targetId: moderationCase.targetId,
          action: moderationCase.action,
        },
        'Moderation notification delivered',
      );
    } catch (error: unknown) {
      if (
        error instanceof DiscordAPIError &&
        error.code === RESTJSONErrorCodes.CannotSendMessagesToThisUser
      ) {
        this.logger.debug(
          {
            guildId: guild.id,
            caseId: moderationCase.id,
            targetId: moderationCase.targetId,
          },
          'Moderation notification unavailable',
        );

        return;
      }

      throw error;
    }
  }
}