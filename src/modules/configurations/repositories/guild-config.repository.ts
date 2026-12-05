import { eq } from 'drizzle-orm';

import type { AppDatabase } from '../../../infrastructure/database/database.js';

import {
  guildConfigs,
  type GuildConfig,
  type NewGuildConfig,
} from '../../../infrastructure/database/schema/index.js';

type GuildConfigUpdate = Partial<
  Pick<GuildConfig, 'locale' | 'timezone'>
>;

export class GuildConfigRepository {
  constructor(private readonly db: AppDatabase) {}

  findById(guildId: string): GuildConfig | undefined {
    return this.db
      .select()
      .from(guildConfigs)
      .where(eq(guildConfigs.guildId, guildId))
      .get();
  }

  findAll(): GuildConfig[] {
    return this.db
      .select()
      .from(guildConfigs)
      .all();
  }

  create(data: NewGuildConfig): GuildConfig {
    return this.db
      .insert(guildConfigs)
      .values(data)
      .returning()
      .get();
  }

  ensure(guildId: string): void {
    this.db
      .insert(guildConfigs)
      .values({ guildId })
      .onConflictDoNothing({
        target: guildConfigs.guildId,
      })
      .run();
  }

  update(
    guildId: string,
    data: GuildConfigUpdate,
  ): GuildConfig | undefined {
    return this.db
      .update(guildConfigs)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(eq(guildConfigs.guildId, guildId))
      .returning()
      .get();
  }
}