import {
  OverwriteType,
  PermissionFlagsBits,
  type GuildMember,
  type VoiceChannel,
} from 'discord.js';

import { logger } from '../../../infrastructure/logger/logger.js';

import type { AppDatabase } from '../../../infrastructure/database/database.js';

import { AppError } from '../../../shared/errors/app.error.js';

import { serializeError } from '../../../shared/utils/error.utils.js';

import type { KeyedLock } from '../../../shared/utils/keyed-lock.utils.js';

import { VoiceChannelStateRepository } from '../repositories/voice-channel-state.repository.js';

import { voiceRoomNameSchema, voiceRoomLimitSchema } from '../schemas/voice-control.schema.js';

import type { VoiceOwnershipService } from './voice-ownership.service.js';

type ConnectPermission = boolean | null;

export class VoiceControlService {
  private readonly logger = logger.child({
    module: 'voice',
    feature: 'control',
  });

  private readonly repository: VoiceChannelStateRepository;

  constructor(
    private readonly ownership: VoiceOwnershipService,
    db: AppDatabase,
    private readonly lock: KeyedLock,
  ) {
    this.repository = new VoiceChannelStateRepository(db);
  }

  async rename(member: GuildMember, name: string): Promise<void> {
    const result = voiceRoomNameSchema.safeParse(name);

    if (!result.success) {
      throw new AppError({
        code: 'VOICE_INVALID_ROOM_NAME',
        category: 'VALIDATION',
        message: 'Voice room name is invalid',
        userMessage: 'Room name must contain 1–100 characters.',
        cause: result.error,
      });
    }

    const channel = this.ownership.getOwnedChannel(member);

    await this.lock.run(channel.id, async () => {
      // Revalidate ownership after acquiring lock.
      this.ownership.requireOwnership(channel, member.id);

      this.validatePermissions(channel);

      // Skip unchanged room name.
      if (channel.name === result.data) {
        return;
      }

      try {
        await channel.setName(result.data, 'Aoi voice room rename');
      } catch (error: unknown) {
        throw new AppError({
          code: 'VOICE_ROOM_RENAME_FAILED',
          category: 'EXTERNAL_SERVICE',
          message: `Failed to rename voice channel ${channel.id}`,
          userMessage: 'Unable to rename your room.',
          cause: error,
        });
      }

      this.logger.info(
        {
          guildId: channel.guildId,
          channelId: channel.id,
          ownerId: member.id,
        },
        'Temporary voice channel renamed',
      );
    });
  }

  async setLimit(member: GuildMember, limit: number): Promise<void> {
    const result = voiceRoomLimitSchema.safeParse(limit);

    if (!result.success) {
      throw new AppError({
        code: 'VOICE_INVALID_ROOM_LIMIT',
        category: 'VALIDATION',
        message: 'Voice room user limit is invalid',
        userMessage: 'Room limit must be between 0 and 99.',
        cause: result.error,
      });
    }

    const channel = this.ownership.getOwnedChannel(member);

    await this.lock.run(channel.id, async () => {
      this.ownership.requireOwnership(channel, member.id);

      this.validatePermissions(channel);

      // Skip unchanged room limit.
      if (channel.userLimit === result.data) {
        return;
      }

      try {
        await channel.setUserLimit(result.data, 'Aoi voice room user limit');
      } catch (error: unknown) {
        throw new AppError({
          code: 'VOICE_ROOM_LIMIT_FAILED',
          category: 'EXTERNAL_SERVICE',
          message: `Failed to update user limit for channel ${channel.id}`,
          userMessage: 'Unable to update your room limit.',
          cause: error,
        });
      }

      this.logger.info(
        {
          guildId: channel.guildId,
          channelId: channel.id,
          ownerId: member.id,
          userLimit: result.data,
        },
        'Temporary voice channel user limit updated',
      );
    });
  }

  async lockRoom(member: GuildMember): Promise<void> {
    await this.setLocked(member, true);
  }

  async unlockRoom(member: GuildMember): Promise<void> {
    await this.setLocked(member, false);
  }

  private async setLocked(member: GuildMember, locked: boolean): Promise<void> {
    const channel = this.ownership.getOwnedChannel(member);

    await this.lock.run(channel.id, async () => {
      const state = this.ownership.requireOwnership(channel, member.id);

      this.validatePermissions(channel, true);

      const everyoneId = channel.guild.roles.everyone.id;
      const ownerId = state.ownerId;

      // Capture current permissions for compensation.
      const previousEveryoneConnect = this.getConnectPermission(channel, everyoneId);

      const previousOwnerConnect = this.getConnectPermission(channel, ownerId);

      // Restore category baseline when unlocking.
      const nextEveryoneConnect = locked
        ? false
        : this.getParentConnectPermission(channel, everyoneId);

      const nextOwnerConnect = locked ? true : this.getParentConnectPermission(channel, ownerId);

      if (
        state.locked === locked &&
        previousEveryoneConnect === nextEveryoneConnect &&
        previousOwnerConnect === nextOwnerConnect
      ) {
        return;
      }

      let ownerPermissionUpdated = false;
      let everyonePermissionUpdated = false;

      try {
        // Preserve owner access when locking the room.
        await channel.permissionOverwrites.edit(
          ownerId,
          {
            Connect: nextOwnerConnect,
          },
          {
            type: OverwriteType.Member,
            reason: 'Aoi voice room access control',
          },
        );

        ownerPermissionUpdated = true;

        // Update general room access.
        await channel.permissionOverwrites.edit(
          everyoneId,
          {
            Connect: nextEveryoneConnect,
          },
          {
            type: OverwriteType.Role,
            reason: 'Aoi voice room access control',
          },
        );

        everyonePermissionUpdated = true;

        // Revalidate authorization after Discord operations.
        this.ownership.requireOwnership(channel, member.id);

        // Persist the resulting lock state.
        const updatedState = this.repository.update(channel.guildId, channel.id, {
          locked,
        });

        if (!updatedState) {
          throw new AppError({
            code: 'VOICE_STATE_NOT_FOUND',
            category: 'NOT_FOUND',
            message: 'Temporary voice channel state is unavailable',
          });
        }
      } catch (error: unknown) {
        // Restore permissions if the operation fails.
        if (everyonePermissionUpdated) {
          await this.restoreConnectPermission(
            channel,
            everyoneId,
            OverwriteType.Role,
            previousEveryoneConnect,
          );
        }

        if (ownerPermissionUpdated) {
          await this.restoreConnectPermission(
            channel,
            ownerId,
            OverwriteType.Member,
            previousOwnerConnect,
          );
        }

        if (error instanceof AppError) {
          throw error;
        }

        throw new AppError({
          code: 'VOICE_ROOM_ACCESS_UPDATE_FAILED',
          category: 'EXTERNAL_SERVICE',
          message: `Failed to update access for channel ${channel.id}`,
          userMessage: 'Unable to update your room access.',
          cause: error,
        });
      }

      this.logger.info(
        {
          guildId: channel.guildId,
          channelId: channel.id,
          ownerId,
          locked,
        },
        'Temporary voice channel access updated',
      );
    });
  }

  private validatePermissions(channel: VoiceChannel, manageOverwrites = false): void {
    const botMember = channel.guild.members.me;

    if (!botMember) {
      throw new AppError({
        code: 'VOICE_CLIENT_NOT_READY',
        category: 'INTERNAL',
        message: 'Bot member is unavailable',
      });
    }

    const permissions = channel.permissionsFor(botMember);

    if (
      !permissions?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ManageChannels]) ||
      (manageOverwrites && !permissions.has(PermissionFlagsBits.ManageRoles))
    ) {
      throw new AppError({
        code: 'VOICE_CONTROL_PERMISSION_DENIED',
        category: 'PERMISSION',
        message: `Missing voice control permissions in channel ${channel.id}`,
        userMessage: 'Aoi does not have the required room permissions.',
      });
    }
  }

  private getConnectPermission(channel: VoiceChannel, targetId: string): ConnectPermission {
    const overwrite = channel.permissionOverwrites.cache.get(targetId);

    if (overwrite?.allow.has(PermissionFlagsBits.Connect)) {
      return true;
    }

    if (overwrite?.deny.has(PermissionFlagsBits.Connect)) {
      return false;
    }

    return null;
  }

  private getParentConnectPermission(channel: VoiceChannel, targetId: string): ConnectPermission {
    const overwrite = channel.parent?.permissionOverwrites.cache.get(targetId);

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
    targetId: string,
    type: OverwriteType,
    connect: ConnectPermission,
  ): Promise<void> {
    try {
      await channel.permissionOverwrites.edit(
        targetId,
        {
          Connect: connect,
        },
        {
          type,
          reason: 'Aoi voice access compensation',
        },
      );
    } catch (error: unknown) {
      this.logger.error(
        {
          guildId: channel.guildId,
          channelId: channel.id,
          targetId,
          error: serializeError(error),
        },
        'Failed to restore voice channel access',
      );
    }
  }
}
