import { and, eq } from 'drizzle-orm';

import type { AppDatabase } from '../../../infrastructure/database/database.js';

import {
  moduleConfigs,
  type ModuleConfig,
  type NewModuleConfig,
} from '../../../infrastructure/database/schema/index.js';

type ModuleConfigUpdate = Partial<
  Pick<ModuleConfig, 'enabled' | 'config'>
>;

export class ModuleConfigRepository {
  constructor(private readonly db: AppDatabase) {}

  findById(
    guildId: string,
    moduleName: string,
  ): ModuleConfig | undefined {
    return this.db
      .select()
      .from(moduleConfigs)
      .where(
        and(
          eq(moduleConfigs.guildId, guildId),
          eq(moduleConfigs.moduleName, moduleName),
        ),
      )
      .get();
  }

  findByGuildId(guildId: string): ModuleConfig[] {
    return this.db
      .select()
      .from(moduleConfigs)
      .where(eq(moduleConfigs.guildId, guildId))
      .all();
  }

  create(data: NewModuleConfig): ModuleConfig {
    return this.db
      .insert(moduleConfigs)
      .values(data)
      .returning()
      .get();
  }

  ensure(
    guildId: string,
    moduleName: string,
  ): void {
    this.db
      .insert(moduleConfigs)
      .values({
        guildId,
        moduleName,
      })
      .onConflictDoNothing({
        target: [
          moduleConfigs.guildId,
          moduleConfigs.moduleName,
        ],
      })
      .run();
  }

  update(
    guildId: string,
    moduleName: string,
    data: ModuleConfigUpdate,
  ): ModuleConfig | undefined {
    return this.db
      .update(moduleConfigs)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(moduleConfigs.guildId, guildId),
          eq(moduleConfigs.moduleName, moduleName),
        ),
      )
      .returning()
      .get();
  }

  upsert(
    guildId: string,
    moduleName: string,
    data: Pick<ModuleConfig, 'enabled' | 'config'>,
  ): ModuleConfig {
    return this.db
      .insert(moduleConfigs)
      .values({
        guildId,
        moduleName,
        ...data,
      })
      .onConflictDoUpdate({
        target: [
          moduleConfigs.guildId,
          moduleConfigs.moduleName,
        ],
        set: {
          ...data,
          updatedAt: new Date(),
        },
      })
      .returning()
      .get();
  }
}