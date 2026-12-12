
import { z } from 'zod';

import {
  MODERATION_ACTIONS,
  MODERATION_SOURCES,
  MODERATION_CASE_STATUSES,
  AUTOMATIC_MODERATION_ACTIONS,
  MODERATION_LIMITS,
} from '../constants/moderation.constants.js';

export const moderationSnowflakeSchema = z
  .string()
  .regex(/^\d{17,20}$/);

export const moderationActionSchema = z.enum(
  MODERATION_ACTIONS,
);

export const moderationSourceSchema = z.enum(
  MODERATION_SOURCES,
);

export const moderationCaseStatusSchema = z.enum(
  MODERATION_CASE_STATUSES,
);

export const automaticModerationActionSchema = z.enum(
  AUTOMATIC_MODERATION_ACTIONS,
);

export const moderationReasonSchema = z
  .string()
  .trim()
  .min(1)
  .max(MODERATION_LIMITS.MAX_REASON_LENGTH);

export const moderationTimeoutDurationSchema = z
  .number()
  .int()
  .min(MODERATION_LIMITS.MIN_TIMEOUT_DURATION_MS)
  .max(MODERATION_LIMITS.MAX_TIMEOUT_DURATION_MS);

export type ModerationAction = z.infer<
  typeof moderationActionSchema
>;

export type ModerationSource = z.infer<
  typeof moderationSourceSchema
>;

export type ModerationCaseStatus = z.infer<
  typeof moderationCaseStatusSchema
>;

export type AutomaticModerationAction = z.infer<
  typeof automaticModerationActionSchema
>;
