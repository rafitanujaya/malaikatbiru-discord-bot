import { ChannelType, Events } from 'discord.js';

import { env } from '../../../config/env.js';

import { logger } from '../../../infrastructure/logger/logger.js';

import type { BotEvent } from '../../../core/types/event.types.js';

import { serializeError } from '../../../shared/utils/error.utils.js';

import type { TemporaryVoiceChannelService } from '../services/temporary-voice-channel.service.js';

import type { VoiceOwnershipService } from '../services/voice-ownership.service.js';

import type { VoiceCleanupService } from '../services/voice-cleanup.service.js';

const eventLogger = logger.child({
  module: 'voice',
  event: Events.VoiceStateUpdate,
});

export function createVoiceStateUpdateEvent(
  temporaryVoiceChannelService: TemporaryVoiceChannelService,
  voiceOwnershipService: VoiceOwnershipService,
  voiceCleanupService: VoiceCleanupService,
): BotEvent<Events.VoiceStateUpdate> {
  return {
    name: Events.VoiceStateUpdate,

    async execute(oldState, newState) {
      // Validate target guild.
      if (newState.guild.id !== env.DISCORD_GUILD_ID) {
        return;
      }

      // Ignore unrelated voice state changes.
      if (oldState.channelId === newState.channelId) {
        return;
      }

      const member = newState.member ?? oldState.member;

      const previousChannel = oldState.channel;
      const currentChannel = newState.channel;

      // Handle occupancy changes in the previous channel.
      if (previousChannel?.type === ChannelType.GuildVoice) {
        try {
          await voiceCleanupService.handleOccupancyChange(previousChannel);
        } catch (error: unknown) {
          eventLogger.error(
            {
              guildId: newState.guild.id,
              channelId: previousChannel.id,
              error: serializeError(error),
            },
            'Previous voice channel cleanup processing failed',
          );
        }
      }

      // Handle occupancy changes in the current channel.
      if (currentChannel?.type === ChannelType.GuildVoice) {
        try {
          await voiceCleanupService.handleOccupancyChange(currentChannel);
        } catch (error: unknown) {
          eventLogger.error(
            {
              guildId: newState.guild.id,
              channelId: currentChannel.id,
              error: serializeError(error),
            },
            'Current voice channel occupancy processing failed',
          );
        }
      }

      // Bot accounts cannot create or own temporary rooms.
      if (!member || member.user.bot) {
        return;
      }

      // Handle ownership when leaving a temporary room.
      if (previousChannel?.type === ChannelType.GuildVoice) {
        try {
          await voiceOwnershipService.handleOwnerLeave(previousChannel, member.id);
        } catch (error: unknown) {
          eventLogger.error(
            {
              guildId: newState.guild.id,
              channelId: previousChannel.id,
              memberId: member.id,
              error: serializeError(error),
            },
            'Automatic voice ownership transfer failed',
          );
        }
      }

      // Handle Join to Create independently.
      if (newState.channelId) {
        await temporaryVoiceChannelService.handleJoin(member, newState.channelId);
      }
    },
  };
}
