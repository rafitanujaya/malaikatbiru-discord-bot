import {
  ChannelType,
  OverwriteType,
  PermissionFlagsBits,
  type GuildMember,
  type VoiceChannel,
} from 'discord.js';

import { env } from '../../../config/env.js';

import { logger } from '../../../infrastructure/logger/logger.js';

import type { AppDatabase } from '../../../infrastructure/database/database.js';

import type { VoiceChannelState } from '../../../infrastructure/database/schema/index.js';

import { AppError } from '../../../shared/errors/app.error.js';

import { serializeError } from '../../../shared/utils/error.utils.js';

import type { KeyedLock } from '../../../shared/utils/keyed-lock.utils.js';

import { VoiceChannelStateRepository } from '../repositories/voice-channel-state.repository.js';

import type { VoiceManagementService } from './voice-management.service.js';

type OwnershipTransferSource = 'automatic' | 'manual' | 'claim';

export class VoiceOwnershipService {
  private readonly logger = logger.child({
    module: 'voice',
    feature: 'ownership',
  });

  private readonly repository: VoiceChannelStateRepository;

  constructor(
    private readonly management: VoiceManagementService,
    db: AppDatabase,
    private readonly lock: KeyedLock,
  ) {
    this.repository = new VoiceChannelStateRepository(db);
  }

  getOwnedChannel(member: GuildMember): VoiceChannel {
    // Validate member eligibility.
    this.validateMember(member);

    const channel = member.voice.channel;

    if (!channel || channel.type !== ChannelType.GuildVoice) {
      throw new AppError({
        code: 'VOICE_CHANNEL_REQUIRED',
        category: 'VALIDATION',
        message: 'Member is not connected to a voice channel',
        userMessage: 'You must join your temporary voice room first.',
      });
    }

    this.requireOwnership(channel, member.id);

    return channel;
  }

  requireOwnership(channel: VoiceChannel, memberId: string): VoiceChannelState {
    const state = this.requireState(channel);

    if (state.ownerId !== memberId || !channel.members.has(memberId)) {
      throw new AppError({
        code: 'VOICE_OWNERSHIP_REQUIRED',
        category: 'PERMISSION',
        message: 'Member does not own this temporary voice channel',
        userMessage: 'Only the room owner can perform this action.',
      });
    }

    return state;
  }

  async handleOwnerLeave(channel: VoiceChannel, memberId: string): Promise<void> {
    if (channel.guildId !== env.DISCORD_GUILD_ID) {
      return;
    }

    await this.lock.run(channel.id, async () => {
      const config = this.management.getActiveConfig(channel.guildId);

      if (!config?.transferOwnershipOnLeave) {
        return;
      }

      const state = this.repository.findById(channel.guildId, channel.id);

      if (!state || state.ownerId !== memberId || channel.members.has(memberId)) {
        return;
      }

      // Select an eligible member deterministically.
      const nextOwner = channel.members
        .filter((member) => !member.user.bot)
        .sort((first, second) => first.id.localeCompare(second.id))
        .first();

      if (!nextOwner) {
        return;
      }

      await this.transferOwnership(channel, state, nextOwner, 'automatic');
    });
  }

  async transfer(owner: GuildMember, target: GuildMember): Promise<void> {
    const channel = this.getOwnedChannel(owner);

    await this.lock.run(channel.id, async () => {
      // Revalidate ownership after acquiring the lock.
      this.validateMember(owner);

      const state = this.requireOwnership(channel, owner.id);

      this.validateTransferTarget(channel, target);

      if (state.ownerId === target.id) {
        return;
      }

      await this.transferOwnership(channel, state, target, 'manual');
    });
  }

  async claim(member: GuildMember): Promise<void> {
    this.validateMember(member);

    const channel = member.voice.channel;

    if (!channel || channel.type !== ChannelType.GuildVoice) {
      throw new AppError({
        code: 'VOICE_CHANNEL_REQUIRED',
        category: 'VALIDATION',
        message: 'Member is not connected to a voice channel',
        userMessage: 'Join a temporary voice room first.',
      });
    }

    await this.lock.run(channel.id, async () => {
      this.validateMember(member);

      const state = this.requireState(channel);

      this.validateTransferTarget(channel, member);

      if (state.ownerId === member.id) {
        return;
      }

      // Ownership can only be claimed when the owner is absent.
      if (channel.members.has(state.ownerId)) {
        throw new AppError({
          code: 'VOICE_OWNER_STILL_PRESENT',
          category: 'CONFLICT',
          message: 'Current voice channel owner is still present',
          userMessage: 'The current room owner is still here.',
        });
      }

      await this.transferOwnership(channel, state, member, 'claim');
    });
  }

  private async transferOwnership(
    channel: VoiceChannel,
    state: VoiceChannelState,
    target: GuildMember,
    source: OwnershipTransferSource,
  ): Promise<void> {
    this.validateTransferTarget(channel, target);

    const previousOwnerId = state.ownerId;

    const previousOwnerConnect = this.getConnectOverwrite(channel, previousOwnerId);

    const targetConnect = this.getConnectOverwrite(channel, target.id);

    let targetPermissionUpdated = false;
    let previousPermissionUpdated = false;

    try {
      // Synchronize owner access for locked rooms.
      if (state.locked) {
        await channel.permissionOverwrites.edit(
          target.id,
          {
            Connect: true,
          },
          {
            type: OverwriteType.Member,
            reason: 'Aoi voice ownership transfer',
          },
        );

        targetPermissionUpdated = true;

        await channel.permissionOverwrites.edit(
          previousOwnerId,
          {
            Connect: this.getParentConnectOverwrite(channel, previousOwnerId),
          },
          {
            type: OverwriteType.Member,
            reason: 'Aoi voice ownership transfer',
          },
        );

        previousPermissionUpdated = true;
      }

      // Revalidate target membership and module state.
      this.validateMember(target);
      this.validateTransferTarget(channel, target);

      // Persist ownership using a single atomic update.
      const updatedState = this.repository.update(channel.guildId, channel.id, {
        ownerId: target.id,
      });

      if (!updatedState) {
        throw new AppError({
          code: 'VOICE_STATE_NOT_FOUND',
          category: 'NOT_FOUND',
          message: 'Temporary voice channel state is unavailable',
        });
      }
    } catch (error: unknown) {
      // Restore Discord permissions if ownership transfer fails.
      if (targetPermissionUpdated) {
        await this.restoreConnectPermission(channel, target.id, targetConnect);
      }

      if (previousPermissionUpdated) {
        await this.restoreConnectPermission(channel, previousOwnerId, previousOwnerConnect);
      }

      throw new AppError({
        code: 'VOICE_OWNERSHIP_TRANSFER_FAILED',
        category: 'EXTERNAL_SERVICE',
        message: `Failed to transfer ownership of channel ${channel.id}`,
        userMessage: 'Unable to transfer room ownership.',
        cause: error,
      });
    }

    this.logger.info(
      {
        guildId: channel.guildId,
        channelId: channel.id,
        previousOwnerId,
        ownerId: target.id,
        source,
      },
      'Voice channel ownership transferred',
    );
  }

  private requireState(channel: VoiceChannel): VoiceChannelState {
    if (
      channel.guildId !== env.DISCORD_GUILD_ID ||
      !this.management.isModuleEnabled(channel.guildId)
    ) {
      throw new AppError({
        code: 'VOICE_MODULE_UNAVAILABLE',
        category: 'PERMISSION',
        message: 'Voice management module is unavailable',
      });
    }

    const state = this.repository.findById(channel.guildId, channel.id);

    if (!state) {
      throw new AppError({
        code: 'VOICE_CHANNEL_NOT_MANAGED',
        category: 'NOT_FOUND',
        message: 'Voice channel is not managed by Aoi',
        userMessage: 'This is not a temporary voice room.',
      });
    }

    return state;
  }

  private validateMember(member: GuildMember): void {
    if (member.guild.id !== env.DISCORD_GUILD_ID || member.user.bot) {
      throw new AppError({
        code: 'VOICE_INVALID_MEMBER',
        category: 'PERMISSION',
        message: 'Member is not eligible for voice management',
      });
    }

    if (!this.management.isModuleEnabled(member.guild.id)) {
      throw new AppError({
        code: 'VOICE_MODULE_DISABLED',
        category: 'CONFLICT',
        message: 'Voice management module is disabled',
        userMessage: 'Voice management is currently disabled.',
      });
    }
  }

  private validateTransferTarget(channel: VoiceChannel, target: GuildMember): void {
    if (
      target.user.bot ||
      target.guild.id !== channel.guildId ||
      target.voice.channelId !== channel.id ||
      !channel.members.has(target.id)
    ) {
      throw new AppError({
        code: 'VOICE_INVALID_TRANSFER_TARGET',
        category: 'VALIDATION',
        message: 'Ownership transfer target is invalid',
        userMessage: 'The new owner must be inside the same room.',
      });
    }
  }

  private getConnectOverwrite(channel: VoiceChannel, memberId: string): boolean | null {
    const overwrite = channel.permissionOverwrites.cache.get(memberId);

    if (overwrite?.allow.has(PermissionFlagsBits.Connect)) {
      return true;
    }

    if (overwrite?.deny.has(PermissionFlagsBits.Connect)) {
      return false;
    }

    return null;
  }

  private getParentConnectOverwrite(channel: VoiceChannel, memberId: string): boolean | null {
    const overwrite = channel.parent?.permissionOverwrites.cache.get(memberId);

    if (overwrite?.allow.has(PermissionFlagsBits.Connect)) {
      return true;
    }

    if (overwrite?.deny.has(PermissionFlagsBits.Connect)) {
      return false;
    }

    return null;
  }

  private async restoreConnectPermission(
    channel: VoiceChannel,
    memberId: string,
    connect: boolean | null,
  ): Promise<void> {
    try {
      await channel.permissionOverwrites.edit(
        memberId,
        {
          Connect: connect,
        },
        {
          type: OverwriteType.Member,
          reason: 'Aoi ownership transfer compensation',
        },
      );
    } catch (error: unknown) {
      this.logger.error(
        {
          guildId: channel.guildId,
          channelId: channel.id,
          memberId,
          error: serializeError(error),
        },
        'Failed to restore voice channel permissions',
      );
    }
  }
}
