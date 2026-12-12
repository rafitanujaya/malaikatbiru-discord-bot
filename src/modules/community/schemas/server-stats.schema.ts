import { z } from 'zod';

const discordChannelIdSchema = z.string().regex(/^\d{17,20}$/);

export const serverStatsConfigSchema = z
  .object({
    enabled: z.boolean().default(false),

    categoryId: discordChannelIdSchema.nullable().default(null),

    adventurersChannelId: discordChannelIdSchema.nullable().default(null),

    botsChannelId: discordChannelIdSchema.nullable().default(null),
  })
  .strict()
  .superRefine((config, ctx) => {
    if (config.enabled) {
      if (!config.categoryId) {
        ctx.addIssue({
          code: 'custom',
          path: ['categoryId'],
          message: 'Server stats category is required',
        });
      }

      if (!config.adventurersChannelId) {
        ctx.addIssue({
          code: 'custom',
          path: ['adventurersChannelId'],
          message: 'Adventurers channel is required',
        });
      }

      if (!config.botsChannelId) {
        ctx.addIssue({
          code: 'custom',
          path: ['botsChannelId'],
          message: 'Bots channel is required',
        });
      }
    }

    const channelIds = [
      config.categoryId,
      config.adventurersChannelId,
      config.botsChannelId,
    ].filter((id) => id !== null);

    if (new Set(channelIds).size !== channelIds.length) {
      ctx.addIssue({
        code: 'custom',
        message: 'Server stats channel IDs must be unique',
      });
    }
  });

export type ServerStatsConfig = z.infer<typeof serverStatsConfigSchema>;

export const DEFAULT_SERVER_STATS_CONFIG: Readonly<ServerStatsConfig> = Object.freeze({
  enabled: false,
  categoryId: null,
  adventurersChannelId: null,
  botsChannelId: null,
});
