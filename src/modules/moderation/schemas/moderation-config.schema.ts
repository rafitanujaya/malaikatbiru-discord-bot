
import { z } from 'zod';

import { MODERATION_LIMITS } from '../constants/moderation.constants.js';
import { normalizeDomain } from '../utils/domain.utils.js';

import {
  moderationSnowflakeSchema,
  automaticModerationActionSchema,
  moderationTimeoutDurationSchema,
} from './moderation-action.schema.js';

const snowflakeListSchema = z
  .array(moderationSnowflakeSchema)
  .max(100)
  .refine(
    (values) =>
      new Set(values).size === values.length,
    {
      message: 'Duplicate IDs are not allowed',
    },
  );

export const moderationLoggingConfigSchema = z
  .object({
    enabled: z
      .boolean()
      .default(true),

    channelId: moderationSnowflakeSchema
      .nullable()
      .default(null),

    logFailedActions: z
      .boolean()
      .default(true),
  })
  .strict();

export const moderationNotificationConfigSchema = z
  .object({
    notifyMember: z
      .boolean()
      .default(true),
  })
  .strict();

export const antiSpamConfigSchema = z
  .object({
    enabled: z
      .boolean()
      .default(false),

    messageThreshold: z
      .number()
      .int()
      .min(3)
      .max(30)
      .default(6),

    windowSeconds: z
      .number()
      .int()
      .min(3)
      .max(60)
      .default(10),

    duplicateMessageThreshold: z
      .number()
      .int()
      .min(2)
      .max(10)
      .default(3),

    duplicateWindowSeconds: z
      .number()
      .int()
      .min(5)
      .max(120)
      .default(30),

    action: automaticModerationActionSchema
      .default('log'),

    timeoutDurationMs: moderationTimeoutDurationSchema
      .default(
        MODERATION_LIMITS.DEFAULT_TIMEOUT_DURATION_MS,
      ),

    cooldownSeconds: z
      .number()
      .int()
      .min(10)
      .max(3600)
      .default(60),

    deleteSpamMessages: z
      .boolean()
      .default(false),
  })
  .strict();

export const antiPhishingConfigSchema = z
  .object({
    enabled: z.boolean().default(false),
    action: automaticModerationActionSchema.default('log'),
    timeoutDurationMs: moderationTimeoutDurationSchema.default(
      MODERATION_LIMITS.DEFAULT_TIMEOUT_DURATION_MS,
    ),
    deleteMaliciousMessages: z.boolean().default(false),
    allowedDomains: z
      .array(
        z.string().transform((value, ctx) => {
          const domain = normalizeDomain(value);

          if (!domain) {
            ctx.addIssue({
              code: 'custom',
              message: 'Invalid trusted domain',
            });

            return z.NEVER;
          }

          return domain;
        }),
      )
      .max(100)
      .refine((domains) => new Set(domains).size === domains.length, {
        message: 'Duplicate domains are not allowed',
      })
      .default([]),
  })
  .strict()
  .superRefine((config, ctx) => {
    if (!config.enabled) {
      return;
    }

    if (config.action !== 'log') {
      ctx.addIssue({
        code: 'custom',
        path: ['action'],
        message: 'Local anti-phishing only supports log-only detection',
      });
    }

    if (config.deleteMaliciousMessages) {
      ctx.addIssue({
        code: 'custom',
        path: ['deleteMaliciousMessages'],
        message: 'Message deletion requires verified threat detection',
      });
    }
  });

export const autoModConfigSchema = z
  .object({
    enabled: z
      .boolean()
      .default(false),

    logExecutions: z
      .boolean()
      .default(true),
  })
  .strict();

export const moderationExemptionsConfigSchema = z
  .object({
    roleIds: snowflakeListSchema
      .default([]),

    channelIds: snowflakeListSchema
      .default([]),

    exemptStaff: z
      .boolean()
      .default(true),

    exemptBots: z
      .literal(true)
      .default(true),
  })
  .strict();

export const moderationConfigSchema = z
  .object({
    logging: moderationLoggingConfigSchema
      .prefault({}),

    notifications: moderationNotificationConfigSchema
      .prefault({}),

    antiSpam: antiSpamConfigSchema
      .prefault({}),

    antiPhishing: antiPhishingConfigSchema
      .prefault({}),

    autoMod: autoModConfigSchema
      .prefault({}),

    exemptions: moderationExemptionsConfigSchema
      .prefault({}),
  })
  .strict()
  .superRefine((config, ctx) => {
    if (
      !config.logging.enabled &&
      (
        (
          config.antiSpam.enabled &&
          config.antiSpam.action === 'log'
        ) ||
        (
          config.antiPhishing.enabled &&
          config.antiPhishing.action === 'log'
        ) ||
        (
          config.autoMod.enabled &&
          config.autoMod.logExecutions
        )
      )
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['logging', 'enabled'],
        message:
          'Moderation logging must be enabled for log-only security policies',
      });
    }

    if (
      (
        config.antiSpam.enabled ||
        config.antiPhishing.enabled ||
        config.autoMod.enabled
      ) &&
      config.logging.enabled &&
      !config.logging.channelId
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['logging', 'channelId'],
        message:
          'A moderation log channel is required when security logging is active',
      });
    }
  });

export type ModerationConfig = z.infer<
  typeof moderationConfigSchema
>;

export type ModerationLoggingConfig = z.infer<
  typeof moderationLoggingConfigSchema
>;

export type ModerationNotificationConfig = z.infer<
  typeof moderationNotificationConfigSchema
>;

export type AntiSpamConfig = z.infer<
  typeof antiSpamConfigSchema
>;

export type AntiPhishingConfig = z.infer<
  typeof antiPhishingConfigSchema
>;

export type AutoModConfig = z.infer<
  typeof autoModConfigSchema
>;

export type ModerationExemptionsConfig = z.infer<
  typeof moderationExemptionsConfigSchema
>;
