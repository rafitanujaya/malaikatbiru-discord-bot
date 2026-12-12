
import { z } from 'zod';

import {
  moderationSnowflakeSchema,
  moderationSourceSchema,
  moderationReasonSchema,
  moderationTimeoutDurationSchema,
} from './moderation-action.schema.js';

const moderationCaseContextSchema = z.object({
  guildId: moderationSnowflakeSchema,

  targetId: moderationSnowflakeSchema,

  moderatorId: moderationSnowflakeSchema.nullable(),

  source: moderationSourceSchema,

  reason: moderationReasonSchema,

  relatedCaseId: z
    .number()
    .int()
    .positive()
    .optional(),
});

export const moderationCaseInputSchema = z
  .discriminatedUnion('action', [
    moderationCaseContextSchema
      .extend({
        action: z.literal('timeout'),

        durationMs: moderationTimeoutDurationSchema,
      })
      .strict(),

    moderationCaseContextSchema
      .extend({
        action: z.enum([
          'warn',
          'untimeout',
          'kick',
          'ban',
          'unban',
        ]),
      })
      .strict(),
  ])
  .superRefine((input, ctx) => {
    // Manual moderation must have an identified actor.
    if (
      input.source === 'manual' &&
      !input.moderatorId
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['moderatorId'],
        message:
          'Manual moderation requires a moderator ID',
      });
    }

    // Automated enforcement is intentionally restricted.
    if (
      input.source === 'automatic' &&
      input.action !== 'warn' &&
      input.action !== 'timeout'
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['action'],
        message:
          'Automatic moderation only supports warn and timeout',
      });
    }
  });

export type ModerationCaseInput = z.infer<
  typeof moderationCaseInputSchema
>;
