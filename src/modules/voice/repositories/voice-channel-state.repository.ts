import { and, count, eq, isNotNull } from 'drizzle-orm';

import type { DatabaseExecutor } from '../../../infrastructure/database/database.js';

import {
  voiceChannelStates,
  type VoiceChannelState,
  type NewVoiceChannelState,
} from '../../../infrastructure/database/schema/index.js';

export type VoiceChannelStateUpdate = Partial<
  Pick<VoiceChannelState, 'ownerId' | 'locked' | 'emptySince'>
>;

export class VoiceChannelStateRepository {
  constructor(private readonly db: DatabaseExecutor) {}

  findById(guildId: string, channelId: string): VoiceChannelState | undefined {
    return this.db
      .select()
      .from(voiceChannelStates)
      .where(this.channelCondition(guildId, channelId))
      .get();
  }

  findByGuildId(guildId: string): VoiceChannelState[] {
    return this.db
      .select()
      .from(voiceChannelStates)
      .where(eq(voiceChannelStates.guildId, guildId))
      .all();
  }

  findByOwnerId(guildId: string, ownerId: string): VoiceChannelState[] {
    return this.db
      .select()
      .from(voiceChannelStates)
      .where(and(eq(voiceChannelStates.guildId, guildId), eq(voiceChannelStates.ownerId, ownerId)))
      .all();
  }

  findEmptyChannels(guildId: string): VoiceChannelState[] {
    return this.db
      .select()
      .from(voiceChannelStates)
      .where(and(eq(voiceChannelStates.guildId, guildId), isNotNull(voiceChannelStates.emptySince)))
      .all();
  }

  countByGuildId(guildId: string): number {
    const result = this.db
      .select({
        total: count(),
      })
      .from(voiceChannelStates)
      .where(eq(voiceChannelStates.guildId, guildId))
      .get();

    return result?.total ?? 0;
  }

  create(data: NewVoiceChannelState): VoiceChannelState {
    return this.db.insert(voiceChannelStates).values(data).returning().get();
  }

  update(
    guildId: string,
    channelId: string,
    data: VoiceChannelStateUpdate,
  ): VoiceChannelState | undefined {
    return this.db
      .update(voiceChannelStates)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(this.channelCondition(guildId, channelId))
      .returning()
      .get();
  }

  delete(guildId: string, channelId: string): boolean {
    const result = this.db
      .delete(voiceChannelStates)
      .where(this.channelCondition(guildId, channelId))
      .run();

    return result.changes > 0;
  }

  private channelCondition(guildId: string, channelId: string) {
    return and(
      eq(voiceChannelStates.guildId, guildId),
      eq(voiceChannelStates.channelId, channelId),
    );
  }
}
