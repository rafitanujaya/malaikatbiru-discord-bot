import { z } from 'zod';

import { DEFAULT_SERVER_STATS_CONFIG, serverStatsConfigSchema } from './server-stats.schema.js';

const channelIdSchema = z.string().regex(/^\d{17,20}$/);

const memberMessageSchema = z
  .object({
    enabled: z.boolean().default(false),

    channelId: channelIdSchema.nullable().default(null),

    message: z.string().trim().min(1).max(1000),
  })
  .superRefine((config, ctx) => {
    if (config.enabled && !config.channelId) {
      ctx.addIssue({
        code: 'custom',
        path: ['channelId'],
        message: 'Channel ID is required when enabled',
      });
    }
  });

export const communityConfigSchema = z
  .object({
    welcome: memberMessageSchema.default({
      enabled: false,
      channelId: null,
      message: 'Welcome {member} to {server}!',
    }),

    goodbye: memberMessageSchema.default({
      enabled: false,
      channelId: null,
      message: '{username} has left {server}.',
    }),

    serverStats: serverStatsConfigSchema.default(() => ({ ...DEFAULT_SERVER_STATS_CONFIG })),
  })
  .strict();

export type CommunityConfig = z.infer<typeof communityConfigSchema>;
