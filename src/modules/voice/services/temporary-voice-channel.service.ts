import {
  ChannelType,
  OverwriteType,
  PermissionFlagsBits,
  PermissionsBitField,
  type GuildMember,
  type OverwriteResolvable,
  type VoiceChannel,
} from 'discord.js';

import { env } from '../../../config/env.js';

import { logger } from '../../../infrastructure/logger/logger.js';

import type { AppDatabase } from '../../../infrastructure/database/database.js';

import type { VoiceChannelState } from '../../../infrastructure/database/schema/index.js';

import { AppError } from '../../../shared/errors/app.error.js';

import { serializeError } from '../../../shared/utils/error.utils.js';

import { VoiceChannelStateRepository } from '../repositories/voice-channel-state.repository.js';

import type { VoiceConfig } from '../schemas/voice-config.schema.js';

import { createVoiceChannelName } from '../utils/voice-channel-name.utils.js';
import type { KeyedLock } from '../../../shared/utils/keyed-lock.utils.js';

import {
  validateVoiceCategory,
  validateVoiceTrigger,
} from '../utils/voice-channel-validation.utils.js';

import type { VoiceManagementService } from './voice-management.service.js';

export class TemporaryVoiceChannelService {
  private readonly logger = logger.child({
    module: 'voice',
    feature: 'temporary-channel',
  });

  private readonly repository: VoiceChannelStateRepository;

  private readonly pendingMembers = new Set<string>();

  constructor(
    private readonly management: VoiceManagementService,
    private readonly db: AppDatabase,
    private readonly lock: KeyedLock,
  ) {
    this.repository = new VoiceChannelStateRepository(db);
  }

  async handleJoin(member: GuildMember, triggerChannelId: string): Promise<void> {
    const guildId = member.guild.id;

    // Validate guild and member eligibility.
    if (guildId !== env.DISCORD_GUILD_ID || member.user.bot) {
      return;
    }

    const config = this.management.getActiveConfig(guildId);

    if (!config || config.triggerChannelId !== triggerChannelId || !config.categoryId) {
      return;
    }

    if (member.voice.channelId !== triggerChannelId) {
      return;
    }

    // Prevent duplicate creation for the same member.
    if (this.pendingMembers.has(member.id)) {
      return;
    }

    this.pendingMembers.add(member.id);

    try {
      // Reuse an existing temporary room when available.
      const existingChannel = await this.findOwnedChannel(member);

      if (!this.isTriggerActive(member, triggerChannelId)) {
        return;
      }

      if (existingChannel) {
        await this.lock.run(existingChannel.id, async () => {
          if (!this.isTriggerActive(member, triggerChannelId)) {
            return;
          }

          const state = this.repository.findById(guildId, existingChannel.id);

          if (!state || state.ownerId !== member.id) {
            return;
          }

          await this.moveMember(member, existingChannel);
        });

        return;
      }

      // Validate capacity, including in-flight creations.
      const channelCount = this.repository.countByGuildId(guildId);

      const pendingCount = this.pendingMembers.size;

      if (channelCount + pendingCount > config.maxTemporaryChannels) {
        this.logger.warn(
          {
            guildId,
            memberId: member.id,
            channelCount,
            pendingCount,
            maxTemporaryChannels: config.maxTemporaryChannels,
          },
          'Temporary voice channel capacity reached',
        );

        return;
      }

      await this.createChannel(member, triggerChannelId, config);
    } finally {
      this.pendingMembers.delete(member.id);
    }
  }

  getState(guildId: string, channelId: string): VoiceChannelState | undefined {
    return this.repository.findById(guildId, channelId);
  }

  private async findOwnedChannel(member: GuildMember): Promise<VoiceChannel | undefined> {
    const states = this.repository.findByOwnerId(member.guild.id, member.id);

    for (const state of states) {
      const channel = await member.guild.channels.fetch(state.channelId);

      if (channel?.type === ChannelType.GuildVoice && channel.guildId === member.guild.id) {
        return channel;
      }
    }

    return undefined;
  }

  private async createChannel(
    member: GuildMember,
    triggerChannelId: string,
    config: VoiceConfig,
  ): Promise<void> {
    const guild = member.guild;

    if (!config.categoryId) {
      return;
    }

    // Validate Discord resources and effective permissions.
    const category = await validateVoiceCategory(guild, config.categoryId);

    await validateVoiceTrigger(guild, triggerChannelId);

    // Revalidate configuration after asynchronous requests.
    const latestConfig = this.management.getActiveConfig(guild.id);

    if (
      !latestConfig ||
      latestConfig.triggerChannelId !== triggerChannelId ||
      latestConfig.categoryId !== category.id ||
      member.voice.channelId !== triggerChannelId
    ) {
      return;
    }

    const channelName = createVoiceChannelName(latestConfig.defaultChannelName, member.displayName);

    const permissionOverwrites = this.createPermissionOverwrites(
      category,
      member,
      latestConfig.defaultLocked,
    );

    let channel: VoiceChannel;

    try {
      channel = await guild.channels.create({
        name: channelName,
        type: ChannelType.GuildVoice,
        parent: category.id,
        userLimit: latestConfig.defaultUserLimit,
        permissionOverwrites,
        reason: `Aoi temporary voice channel for ${member.id}`,
      });
    } catch (error: unknown) {
      throw new AppError({
        code: 'VOICE_CHANNEL_CREATION_FAILED',
        category: 'EXTERNAL_SERVICE',
        message: 'Failed to create temporary voice channel',
        cause: error,
      });
    }

    try {
      // Persist runtime state before moving the member.
      this.repository.create({
        guildId: guild.id,
        channelId: channel.id,
        ownerId: member.id,
        locked: latestConfig.defaultLocked,
        emptySince: new Date(),
      });
    } catch (error: unknown) {
      // Compensate for failed runtime state persistence.
      try {
        if (channel.members.size === 0) {
          await channel.delete('Aoi voice state persistence failed');
        }
      } catch (cleanupError: unknown) {
        this.logger.error(
          {
            guildId: guild.id,
            channelId: channel.id,
            error: serializeError(cleanupError),
          },
          'Failed to compensate temporary channel creation',
        );
      }

      throw new AppError({
        code: 'VOICE_STATE_PERSISTENCE_FAILED',
        category: 'INTERNAL',
        message: 'Failed to persist temporary voice channel state',
        cause: error,
      });
    }

    this.logger.info(
      {
        guildId: guild.id,
        channelId: channel.id,
        ownerId: member.id,
        locked: latestConfig.defaultLocked,
        userLimit: latestConfig.defaultUserLimit,
      },
      'Temporary voice channel created',
    );

    // Member may have left during channel creation.
    if (!this.isTriggerActive(member, triggerChannelId)) {
      await this.cleanupFailedCreation(channel);

      return;
    }

    try {
      await this.moveMember(member, channel);
    } catch (error: unknown) {
      await this.cleanupFailedCreation(channel);

      throw error;
    }
  }

  private createPermissionOverwrites(
    category: NonNullable<VoiceChannel['parent']>,
    member: GuildMember,
    locked: boolean,
  ): OverwriteResolvable[] {
    // Preserve category permission overwrites.
    const overwrites: OverwriteResolvable[] = category.permissionOverwrites.cache.map(
      (overwrite) => ({
        id: overwrite.id,
        type: overwrite.type,
        allow: overwrite.allow,
        deny: overwrite.deny,
      }),
    );

    if (!locked) {
      return overwrites;
    }

    const everyoneId = member.guild.roles.everyone.id;

    const everyoneOverwrite = category.permissionOverwrites.cache.get(everyoneId);

    const ownerOverwrite = category.permissionOverwrites.cache.get(member.id);

    const everyoneAllow = new PermissionsBitField(everyoneOverwrite?.allow.bitfield ?? 0n).remove(
      PermissionFlagsBits.Connect,
    );

    const everyoneDeny = new PermissionsBitField(everyoneOverwrite?.deny.bitfield ?? 0n).add(
      PermissionFlagsBits.Connect,
    );

    const ownerAllow = new PermissionsBitField(ownerOverwrite?.allow.bitfield ?? 0n).add(
      PermissionFlagsBits.Connect,
    );

    const ownerDeny = new PermissionsBitField(ownerOverwrite?.deny.bitfield ?? 0n).remove(
      PermissionFlagsBits.Connect,
    );

    return [
      ...overwrites.filter(
        (overwrite) => overwrite.id !== everyoneId && overwrite.id !== member.id,
      ),
      {
        id: everyoneId,
        type: OverwriteType.Role,
        allow: everyoneAllow,
        deny: everyoneDeny,
      },
      {
        id: member.id,
        type: OverwriteType.Member,
        allow: ownerAllow,
        deny: ownerDeny,
      },
    ];
  }

  private async moveMember(member: GuildMember, channel: VoiceChannel): Promise<void> {
    try {
      await member.voice.setChannel(channel, 'Aoi Join to Create');
    } catch (error: unknown) {
      throw new AppError({
        code: 'VOICE_MEMBER_MOVE_FAILED',
        category: 'EXTERNAL_SERVICE',
        message: `Failed to move member ${member.id}`,
        cause: error,
      });
    }

    this.repository.update(member.guild.id, channel.id, {
      emptySince: null,
    });

    this.logger.debug(
      {
        guildId: member.guild.id,
        channelId: channel.id,
        memberId: member.id,
      },
      'Member moved to temporary voice channel',
    );
  }

  private isTriggerActive(member: GuildMember, triggerChannelId: string): boolean {
    const config = this.management.getActiveConfig(member.guild.id);

    return (
      config?.triggerChannelId === triggerChannelId && member.voice.channelId === triggerChannelId
    );
  }

  private async cleanupFailedCreation(channel: VoiceChannel): Promise<void> {
    // Never delete an occupied room.
    if (channel.members.size > 0) {
      return;
    }

    try {
      await channel.delete('Aoi temporary voice channel creation cancelled');

      this.repository.delete(channel.guildId, channel.id);

      this.logger.info(
        {
          guildId: channel.guildId,
          channelId: channel.id,
        },
        'Unused temporary voice channel removed',
      );
    } catch (error: unknown) {
      // Retain runtime state for recovery.
      this.logger.warn(
        {
          guildId: channel.guildId,
          channelId: channel.id,
          error: serializeError(error),
        },
        'Failed to clean up temporary voice channel',
      );
    }
  }

  getSummary(guildId: string): {
    totalChannels: number;
    lockedChannels: number;
    emptyChannels: number;
  } {
    const states = this.repository.findByGuildId(guildId);

    return {
      totalChannels: states.length,

      lockedChannels: states.filter((state) => state.locked).length,

      emptyChannels: states.filter((state) => state.emptySince !== null).length,
    };
  }
}
