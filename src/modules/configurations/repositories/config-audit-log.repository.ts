import { desc, eq } from 'drizzle-orm';

import type { AppDatabase } from '../../../infrastructure/database/database.js';

import {
  configAuditLogs,
  type ConfigAuditLog,
  type NewConfigAuditLog,
} from '../../../infrastructure/database/schema/index.js';

export class ConfigAuditLogRepository {
  constructor(private readonly db: AppDatabase) {}

  create(data: NewConfigAuditLog): ConfigAuditLog {
    return this.db
      .insert(configAuditLogs)
      .values(data)
      .returning()
      .get();
  }

  findById(id: number): ConfigAuditLog | undefined {
    return this.db
      .select()
      .from(configAuditLogs)
      .where(eq(configAuditLogs.id, id))
      .get();
  }

  findByGuildId(
    guildId: string,
    limit = 50,
    offset = 0,
  ): ConfigAuditLog[] {
    return this.db
      .select()
      .from(configAuditLogs)
      .where(eq(configAuditLogs.guildId, guildId))
      .orderBy(
        desc(configAuditLogs.createdAt),
        desc(configAuditLogs.id),
      )
      .limit(limit)
      .offset(offset)
      .all();
  }
}