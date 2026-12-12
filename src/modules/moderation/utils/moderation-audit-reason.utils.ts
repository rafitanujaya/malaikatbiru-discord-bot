
import type { ModerationCase } from '../../../infrastructure/database/schema/index.js';

const MAX_AUDIT_REASON_LENGTH = 512;

export function createModerationAuditReason(
  moderationCase: ModerationCase,
): string {
  const actor =
    moderationCase.moderatorId ?? 'system';

  const reason = [
    `[Aoi Case #${moderationCase.id}]`,
    `[Actor: ${actor}]`,
    moderationCase.reason,
  ].join(' ');

  let result = '';

  for (const character of reason) {
    if (
      result.length + character.length >
      MAX_AUDIT_REASON_LENGTH
    ) {
      break;
    }

    result += character;
  }

  return result;
}
