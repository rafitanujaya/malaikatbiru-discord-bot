import type { Guild } from 'discord.js';

import { logger } from '../../../infrastructure/logger/logger.js';
import type { ModerationCase } from '../../../infrastructure/database/schema/index.js';
import { serializeError } from '../../../shared/utils/error.utils.js';
import { MODERATION_MODULE_NAME } from '../constants/moderation.constants.js';
import type { ModerationLogService } from './moderation-log.service.js';
import type { ModerationManagementService } from './moderation-management.service.js';
import type { ModerationNotificationService } from './moderation-notification.service.js';

export class ModerationFeedbackService {
  private readonly logger = logger.child({
    module: MODERATION_MODULE_NAME,
    feature: 'feedback',
  });

  constructor(
    private readonly management: ModerationManagementService,
    private readonly logs: ModerationLogService,
    private readonly notifications: ModerationNotificationService,
  ) {}

  async publish(
    guild: Guild,
    moderationCase: ModerationCase,
  ): Promise<void> {
    try {
      const config = this.management.getConfig(guild.id);

      const [logResult, notificationResult] = await Promise.allSettled([
        this.logs.publish(guild, moderationCase, config.logging),
        this.notifications.notify(
          guild,
          moderationCase,
          config.notifications,
        ),
      ]);

      if (logResult.status === 'rejected') {
        this.logger.warn(
          {
            guildId: guild.id,
            caseId: moderationCase.id,
            error: serializeError(logResult.reason),
          },
          'Failed to publish moderation log',
        );
      }

      if (notificationResult.status === 'rejected') {
        this.logger.warn(
          {
            guildId: guild.id,
            caseId: moderationCase.id,
            targetId: moderationCase.targetId,
            error: serializeError(notificationResult.reason),
          },
          'Failed to deliver moderation notification',
        );
      }
    } catch (error: unknown) {
      this.logger.warn(
        {
          guildId: guild.id,
          caseId: moderationCase.id,
          error: serializeError(error),
        },
        'Failed to process moderation feedback',
      );
    }
  }
}