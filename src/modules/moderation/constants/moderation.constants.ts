
export const MODERATION_MODULE_NAME = 'moderation';

export const MODERATION_ACTIONS = [
  'warn',
  'timeout',
  'untimeout',
  'kick',
  'ban',
  'unban',
] as const;

export const MODERATION_SOURCES = [
  'manual',
  'automatic',
  'automod',
] as const;

export const MODERATION_CASE_STATUSES = [
  'pending',
  'completed',
  'failed',
  'unknown',
] as const;

export const AUTOMATIC_MODERATION_ACTIONS = [
  'log',
  'warn',
  'timeout',
] as const;

export const MODERATION_LIMITS = {
  MAX_REASON_LENGTH: 400,

  MAX_TIMEOUT_DURATION_MS:
    28 * 24 * 60 * 60 * 1000,

  MIN_TIMEOUT_DURATION_MS:
    60 * 1000,

  DEFAULT_TIMEOUT_DURATION_MS:
    10 * 60 * 1000,

  MAX_HISTORY_LIMIT: 25,

  DEFAULT_HISTORY_LIMIT: 10,
} as const;
