
import { AppError } from '../../../shared/errors/app.error.js';

import { moderationTimeoutDurationSchema } from '../schemas/moderation-action.schema.js';

const DURATION_MULTIPLIERS = {
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
  w: 7 * 24 * 60 * 60 * 1000,
} as const;

type DurationUnit = keyof typeof DURATION_MULTIPLIERS;

export function parseModerationDuration(
  input: string,
): number {
  const normalized = input.trim().toLowerCase();

  const match = /^(\d+)([mhdw])$/u.exec(
    normalized,
  );

  if (!match) {
    throw new AppError({
      code: 'MODERATION_DURATION_INVALID_FORMAT',
      category: 'VALIDATION',
      message: 'Moderation duration format is invalid',
      userMessage:
        'Use a valid duration such as 10m, 2h, 7d, or 4w.',
    });
  }

  const value = Number(match[1]);

  const unit = match[2] as DurationUnit;

  const durationMs =
    value * DURATION_MULTIPLIERS[unit];

  const result =
    moderationTimeoutDurationSchema.safeParse(
      durationMs,
    );

  if (!result.success) {
    throw new AppError({
      code: 'MODERATION_DURATION_OUT_OF_RANGE',
      category: 'VALIDATION',
      message: 'Moderation duration is out of range',
      userMessage:
        'Timeout duration must be between 1 minute and 28 days.',
      cause: result.error,
    });
  }

  return result.data;
}

export function formatModerationDuration(
  durationMs: number,
): string {
  if (
    !Number.isFinite(durationMs) ||
    durationMs < 0
  ) {
    return 'Unknown';
  }

  if (durationMs === 0) {
    return '0s';
  }

  let remaining = Math.floor(durationMs / 1000);

  const units = [
    { label: 'd', seconds: 86_400 },
    { label: 'h', seconds: 3_600 },
    { label: 'm', seconds: 60 },
    { label: 's', seconds: 1 },
  ] as const;

  const parts: string[] = [];

  for (const unit of units) {
    const value = Math.floor(
      remaining / unit.seconds,
    );

    if (value > 0) {
      parts.push(`${value}${unit.label}`);

      remaining %= unit.seconds;
    }
  }

  return parts.join(' ') || '<1s';
}
