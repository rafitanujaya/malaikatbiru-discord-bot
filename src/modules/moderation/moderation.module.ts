import { env } from '../../config/env.js';
import type { ApplicationServices } from '../../core/types/application.types.js';
import type { BotModule } from '../../core/types/module.types.js';
import { KeyedLock } from '../../shared/utils/keyed-lock.utils.js';
import { createModCommand } from './commands/mod.command.js';
import { createModerationCommand } from './commands/moderation.command.js';
import { ANTI_PHISHING_LIMITS } from './constants/anti-phishing.constants.js';
import { MODERATION_MODULE_NAME } from './constants/moderation.constants.js';
import { createModerationMessageCreateEvent } from './events/moderation-message-create.event.js';
import { AntiPhishingService } from './services/anti-phishing.service.js';
import { AntiSpamService } from './services/anti-spam.service.js';
import { ModerationActionService } from './services/moderation-action.service.js';
import { ModerationAuthorizationService } from './services/moderation-authorization.service.js';
import { ModerationCaseService } from './services/moderation-case.service.js';
import { ModerationFeedbackService } from './services/moderation-feedback.service.js';
import { ModerationLogService } from './services/moderation-log.service.js';
import { ModerationManagementService } from './services/moderation-management.service.js';
import { ModerationNotificationService } from './services/moderation-notification.service.js';

const ANTI_SPAM_CLEANUP_INTERVAL_MS = 60_000;

export function createModerationModule(services: ApplicationServices): BotModule {
  const moderationTargetLock = new KeyedLock();

  const management = new ModerationManagementService(services.configuration);

  const cases = new ModerationCaseService(services.database);
  const authorization = new ModerationAuthorizationService(management);
  const logs = new ModerationLogService();
  const notifications = new ModerationNotificationService();

  const feedback = new ModerationFeedbackService(management, logs, notifications);

  const actions = new ModerationActionService(authorization, cases, moderationTargetLock, feedback);

  const antiSpam = new AntiSpamService(management, authorization, actions, logs);

  const antiPhishing = new AntiPhishingService(management, authorization, logs);

  return {
    name: MODERATION_MODULE_NAME,
    configurable: true,

    register(context) {
      cases.recoverPendingCases(env.DISCORD_GUILD_ID, new Date());

      context.registerCommand(createModCommand(actions, authorization, cases));

      context.registerCommand(createModerationCommand(management));

      context.registerEvent(createModerationMessageCreateEvent(antiSpam, antiPhishing));

      services.scheduler.register({
        name: 'moderation:anti-spam-cleanup',
        intervalMs: ANTI_SPAM_CLEANUP_INTERVAL_MS,
        runOnStart: false,

        async execute() {
          antiSpam.prune();
        },
      });

      services.scheduler.register({
        name: 'moderation:anti-phishing-cleanup',
        intervalMs: ANTI_PHISHING_LIMITS.CLEANUP_INTERVAL_MS,
        runOnStart: false,

        async execute() {
          antiPhishing.prune();
        },
      });

      services.lifecycle.registerShutdownHook('moderation:security-cleanup', () => {
        antiSpam.stop();
        antiPhishing.stop();
      });
    },
  };
}
