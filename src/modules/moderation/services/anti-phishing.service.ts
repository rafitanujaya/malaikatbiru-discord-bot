import type { Message } from 'discord.js';

import { env } from '../../../config/env.js';
import { logger } from '../../../infrastructure/logger/logger.js';
import { serializeError } from '../../../shared/utils/error.utils.js';
import { MODERATION_MODULE_NAME } from '../constants/moderation.constants.js';
import { URL_RISK_SIGNAL_LABELS } from '../constants/url-analysis.constants.js';
import { UrlRiskDetector } from '../detectors/url-risk.detector.js';
import { SecurityAlertCooldown } from '../utils/security-alert-cooldown.utils.js';
import { extractHttpUrls } from '../utils/url-extraction.utils.js';
import type { ModerationAuthorizationService } from './moderation-authorization.service.js';
import type { ModerationLogService } from './moderation-log.service.js';
import type { ModerationManagementService } from './moderation-management.service.js';

export class AntiPhishingService {
  private readonly logger = logger.child({
    module: MODERATION_MODULE_NAME,
    feature: 'anti-phishing',
  });

  private readonly detector = new UrlRiskDetector();
  private readonly cooldown = new SecurityAlertCooldown();

  constructor(
    private readonly management: ModerationManagementService,
    private readonly authorization: ModerationAuthorizationService,
    private readonly logs: ModerationLogService,
  ) {}

  async handleMessage(message: Message): Promise<void> {
    if (
      !message.inGuild() ||
      message.guildId !== env.DISCORD_GUILD_ID ||
      message.author.bot ||
      message.webhookId ||
      message.system ||
      !message.member ||
      !message.content
    ) {
      return;
    }

    const config = this.management.getActiveConfig(message.guildId);

    if (!config?.antiPhishing.enabled) {
      return;
    }

    if (!config.logging.enabled || !config.logging.channelId) {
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

    const policy = eligibility.config.antiPhishing;

    if (!policy.enabled) {
      return;
    }

    const urls = extractHttpUrls(message.content);

    if (urls.length === 0) {
      return;
    }

    const results = urls.map((url) =>
      this.detector.analyze(url, policy.allowedDomains),
    );

    const suspiciousUrls = results.filter(
      (result) => result.riskLevel === 'suspicious',
    );

    if (suspiciousUrls.length === 0) {
      return;
    }

    const key = `${message.guildId}:${message.author.id}`;

    if (!this.cooldown.acquire(key)) {
      return;
    }

    const signals = [
      ...new Set(suspiciousUrls.flatMap((result) => result.signals)),
    ];

    const trustedCount = suspiciousUrls.filter(
      (result) => result.trusted,
    ).length;

    const reason = [
      `Detected ${suspiciousUrls.length} suspicious URL(s).`,
      '',
      ...signals.map((signal) => `• ${URL_RISK_SIGNAL_LABELS[signal]}`),
      '',
      `Trusted domain matches: ${trustedCount}`,
      'Local heuristic detection only. Manual verification is required.',
    ].join('\n');

    this.logger.info(
      {
        guildId: message.guildId,
        targetId: message.author.id,
        channelId: message.channelId,
        messageId: message.id,
        suspiciousUrlCount: suspiciousUrls.length,
        trustedCount,
        signals,
      },
      'Suspicious URLs detected',
    );

    try {
      await this.logs.publishSecurityAlert(
        message.guild,
        {
          feature: 'Suspicious URL detection',
          targetId: message.author.id,
          channelId: message.channelId,
          messageId: message.id,
          reason,
        },
        eligibility.config.logging,
      );
    } catch (error: unknown) {
      this.logger.warn(
        {
          guildId: message.guildId,
          channelId: message.channelId,
          messageId: message.id,
          error: serializeError(error),
        },
        'Failed to publish suspicious URL alert',
      );
    }
  }

  prune(): void {
    this.cooldown.prune();
  }

  stop(): void {
    this.cooldown.clear();
  }
}