
import {
  and,
  count,
  desc,
  eq,
  lt,
} from 'drizzle-orm';

import type { DatabaseExecutor } from '../../../infrastructure/database/database.js';

import {
  moderationCases,
  type ModerationCase,
  type NewModerationCase,
} from '../../../infrastructure/database/schema/index.js';

import { MODERATION_LIMITS } from '../constants/moderation.constants.js';

import type {
  ModerationCaseStatus,
} from '../schemas/moderation-action.schema.js';

export type ModerationCaseTransition = Pick<
  ModerationCase,
  'status' | 'errorCode' | 'completedAt' | 'expiresAt'
>;

export class ModerationCaseRepository {
  constructor(
    private readonly db: DatabaseExecutor,
  ) {}

  create(
    data: NewModerationCase,
  ): ModerationCase {
    return this.db
      .insert(moderationCases)
      .values(data)
      .returning()
      .get();
  }

  findById(
    guildId: string,
    caseId: number,
  ): ModerationCase | undefined {
    return this.db
      .select()
      .from(moderationCases)
      .where(
        this.caseCondition(guildId, caseId),
      )
      .get();
  }

  findByTargetId(
    guildId: string,
    targetId: string,
    limit: number = MODERATION_LIMITS.DEFAULT_HISTORY_LIMIT,
    beforeCaseId?: number,
  ): ModerationCase[] {
    return this.db
      .select()
      .from(moderationCases)
      .where(
        and(
          eq(moderationCases.guildId, guildId),
          eq(moderationCases.targetId, targetId),
          beforeCaseId === undefined
            ? undefined
            : lt(moderationCases.id, beforeCaseId),
        ),
      )
      .orderBy(desc(moderationCases.id))
      .limit(limit)
      .all();
  }

  findByStatus(
    guildId: string,
    status: ModerationCaseStatus,
    limit: number = MODERATION_LIMITS.DEFAULT_HISTORY_LIMIT,
  ): ModerationCase[] {
    return this.db
      .select()
      .from(moderationCases)
      .where(
        and(
          eq(moderationCases.guildId, guildId),
          eq(moderationCases.status, status),
        ),
      )
      .orderBy(desc(moderationCases.id))
      .limit(limit)
      .all();
  }

  countByTargetId(
    guildId: string,
    targetId: string,
  ): number {
    const result = this.db
      .select({
        total: count(),
      })
      .from(moderationCases)
      .where(
        and(
          eq(moderationCases.guildId, guildId),
          eq(moderationCases.targetId, targetId),
        ),
      )
      .get();

    return result?.total ?? 0;
  }

  countCompletedWarnings(
    guildId: string,
    targetId: string,
  ): number {
    const result = this.db
      .select({
        total: count(),
      })
      .from(moderationCases)
      .where(
        and(
          eq(moderationCases.guildId, guildId),
          eq(moderationCases.targetId, targetId),
          eq(moderationCases.action, 'warn'),
          eq(moderationCases.status, 'completed'),
        ),
      )
      .get();

    return result?.total ?? 0;
  }

  transition(
    guildId: string,
    caseId: number,
    expectedStatus: ModerationCaseStatus,
    data: ModerationCaseTransition,
  ): ModerationCase | undefined {
    return this.db
      .update(moderationCases)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(
        and(
          this.caseCondition(guildId, caseId),
          eq(moderationCases.status, expectedStatus),
        ),
      )
      .returning()
      .get();
  }

  markStalePendingAsUnknown(
    guildId: string,
    olderThan: Date,
  ): number {
    const result = this.db
      .update(moderationCases)
      .set({
        status: 'unknown',
        errorCode: 'MODERATION_RESULT_UNCONFIRMED',
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(moderationCases.guildId, guildId),
          eq(moderationCases.status, 'pending'),
          lt(moderationCases.createdAt, olderThan),
        ),
      )
      .run();

    return result.changes;
  }

  private caseCondition(
    guildId: string,
    caseId: number,
  ) {
    return and(
      eq(moderationCases.guildId, guildId),
      eq(moderationCases.id, caseId),
    );
  }
}
