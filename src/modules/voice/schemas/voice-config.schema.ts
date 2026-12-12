import { z } from 'zod';

const snowflakeSchema = z.string().regex(/^\d{17,20}$/);

export const voiceConfigSchema = z
  .object({
    triggerChannelId: snowflakeSchema.nullable().default(null),

    categoryId: snowflakeSchema.nullable().default(null),

    controlChannelId: snowflakeSchema.nullable().default(null),

    controlMessageId: snowflakeSchema.nullable().default(null),

    defaultChannelName: z.string().trim().min(1).max(100).default("{username}'s Room"),

    defaultUserLimit: z.number().int().min(0).max(99).default(0),

    defaultLocked: z.boolean().default(false),

    cleanupDelaySeconds: z.number().int().min(0).max(60).default(5),

    maxTemporaryChannels: z.number().int().min(1).max(30).default(20),

    transferOwnershipOnLeave: z.boolean().default(true),
  })
  .strict()
  .superRefine((config, ctx) => {
    const channelIds = [config.triggerChannelId, config.categoryId, config.controlChannelId].filter(
      (id) => id !== null,
    );

    if (new Set(channelIds).size !== channelIds.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['triggerChannelId'],
        message: 'Voice configuration channels must be distinct',
      });
    }

    if (config.controlMessageId && !config.controlChannelId) {
      ctx.addIssue({
        code: 'custom',
        path: ['controlMessageId'],
        message: 'Control channel is required for a control message',
      });
    }
  });

export type VoiceConfig = z.infer<typeof voiceConfigSchema>;
