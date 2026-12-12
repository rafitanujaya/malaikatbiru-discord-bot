import type { BaseInteraction, GuildMember } from 'discord.js';

import { env } from '../../../config/env.js';

import { AppError } from '../../../shared/errors/app.error.js';

export function requireVoiceInteractionMember(interaction: BaseInteraction): GuildMember {
  if (!interaction.inCachedGuild() || interaction.guildId !== env.DISCORD_GUILD_ID) {
    throw new AppError({
      code: 'VOICE_INTERACTION_INVALID_GUILD',
      category: 'PERMISSION',
      message: 'Voice interaction is unavailable in this guild',
    });
  }

  const member = interaction.member;

  if (member.user.bot) {
    throw new AppError({
      code: 'VOICE_INTERACTION_INVALID_MEMBER',
      category: 'PERMISSION',
      message: 'Member is not eligible for voice interaction',
    });
  }

  return member;
}

export function validateVoiceSessionChannel(member: GuildMember, channelId: string): void {
  if (member.voice.channelId !== channelId) {
    throw new AppError({
      code: 'VOICE_SESSION_CHANNEL_CHANGED',
      category: 'CONFLICT',
      message: 'Member voice channel has changed during interaction',
      userMessage: 'Your voice room has changed. Please open a new prompt.',
    });
  }
}
