import type {
  ModerationAction,
  ModerationCaseStatus,
  ModerationSource,
} from '../schemas/moderation-action.schema.js';

export const MODERATION_ACTION_LABELS = {
  warn: 'Warning',
  timeout: 'Timeout',
  untimeout: 'Timeout Removed',
  kick: 'Kick',
  ban: 'Ban',
  unban: 'Unban',
} as const satisfies Record<ModerationAction, string>;

export const MODERATION_ACTION_COLORS = {
  warn: 0xf59e0b,
  timeout: 0xf97316,
  untimeout: 0x22c55e,
  kick: 0xef4444,
  ban: 0xdc2626,
  unban: 0x22c55e,
} as const satisfies Record<ModerationAction, number>;

export const MODERATION_STATUS_LABELS = {
  pending: 'Pending',
  completed: 'Completed',
  failed: 'Failed',
  unknown: 'Unknown',
} as const satisfies Record<ModerationCaseStatus, string>;

export const MODERATION_SOURCE_LABELS = {
  manual: 'Manual',
  automatic: 'Automatic',
  automod: 'Discord AutoMod',
} as const satisfies Record<ModerationSource, string>;

export const MODERATION_STATUS_COLORS = {
  pending: 0x94a3b8,
  failed: 0xef4444,
  unknown: 0xeab308,
} as const;