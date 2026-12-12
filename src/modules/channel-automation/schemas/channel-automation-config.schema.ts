import { z } from 'zod';
import { isValidUnicodeEmoji } from '../utils/emoji.utils.js';

const snowflakeSchema = z.string().regex(/^\d{17,20}$/);

export const contentModeSchema = z.enum(['any', 'image', 'video', 'media', 'attachment']);

export const contentValidationSchema = z
  .object({
    mode: contentModeSchema.default('any'),
    allowCaption: z.boolean().default(true),
  })
  .strict();

export const autoThreadSchema = z
  .object({
    enabled: z.boolean().default(false),
    autoArchiveDuration: z
      .union([z.literal(60), z.literal(1440), z.literal(4320), z.literal(10080)])
      .default(1440),
  })
  .strict();

export const autoReactionSchema = z
  .object({
    enabled: z.boolean().default(false),

    emojis: z
      .array(
        z.string().trim().min(1).max(64).refine(isValidUnicodeEmoji, {
          message: 'Invalid Unicode emoji.',
        }),
      )
      .max(3)
      .default([]),
  })
  .strict()
  .superRefine((config, ctx) => {
    if (config.enabled && config.emojis.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['emojis'],
        message: 'At least one emoji is required.',
      });
    }

    if (new Set(config.emojis).size !== config.emojis.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['emojis'],
        message: 'Duplicate emojis are not allowed.',
      });
    }
  });

export const stickyMessageSchema = z
  .object({
    enabled: z.boolean().default(false),

    message: z.string().trim().min(1).max(2000).nullable().default(null),

    messageThreshold: z.number().int().min(5).max(100).default(10),

    cooldownSeconds: z.number().int().min(30).max(3600).default(60),
  })
  .strict()
  .superRefine((config, ctx) => {
    if (config.enabled && config.message === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['message'],
        message: 'Sticky message content is required.',
      });
    }
  });

export const invalidMessageSchema = z
  .object({
    notify: z.boolean().default(true),

    notificationDurationSeconds: z.number().int().min(5).max(60).default(10),
  })
  .strict();

export const channelRuleSchema = z
  .object({
    enabled: z.boolean().default(false),

    contentValidation: contentValidationSchema.prefault({}),

    autoThread: autoThreadSchema.prefault({}),

    autoReaction: autoReactionSchema.prefault({}),

    stickyMessage: stickyMessageSchema.prefault({}),

    invalidMessage: invalidMessageSchema.prefault({}),
  })
  .strict();

export const channelAutomationConfigSchema = z
  .object({
    channels: z.record(snowflakeSchema, channelRuleSchema).default({}),
  })
  .strict();

export type ContentMode = z.infer<typeof contentModeSchema>;

export type ContentValidationConfig = z.infer<typeof contentValidationSchema>;

export type AutoThreadConfig = z.infer<typeof autoThreadSchema>;

export type AutoReactionConfig = z.infer<typeof autoReactionSchema>;

export type StickyMessageConfig = z.infer<typeof stickyMessageSchema>;

export type InvalidMessageConfig = z.infer<typeof invalidMessageSchema>;

export type ChannelRule = z.infer<typeof channelRuleSchema>;

export type ChannelAutomationConfig = z.infer<typeof channelAutomationConfigSchema>;
