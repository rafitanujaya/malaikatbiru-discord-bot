import {
  ChannelType,
  PermissionFlagsBits,
  type Guild,
  type TextChannel,
} from 'discord.js';

import { AppError } from '../../../shared/errors/app.error.js';

export async function validateModerationLogChannel(
  guild: Guild,
  channelId: string,
): Promise<TextChannel> {
  const channel = await guild.channels.fetch(channelId, {
    force: true,
  });

  if (
    !channel ||
    channel.type !== ChannelType.GuildText ||
    channel.guildId !== guild.id
  ) {
    throw new AppError({
      code: 'MODERATION_LOG_CHANNEL_INVALID',
      category: 'VALIDATION',
      message: 'Configured moderation log channel is invalid',
      userMessage: 'Please select a valid text channel.',
    });
  }

  const botMember = guild.members.me ?? await guild.members.fetchMe();
  const permissions = channel.permissionsFor(botMember);

  if (
    !permissions?.has([
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.EmbedLinks,
    ])
  ) {
    throw new AppError({
      code: 'MODERATION_LOG_PERMISSION_DENIED',
      category: 'PERMISSION',
      message: 'Aoi lacks moderation log channel permissions',
      userMessage: 'Aoi cannot send moderation logs to this channel.',
    });
  }

  const everyonePermissions = channel.permissionsFor(guild.roles.everyone);

  if (everyonePermissions.has(PermissionFlagsBits.ViewChannel)) {
    throw new AppError({
      code: 'MODERATION_LOG_CHANNEL_PUBLIC',
      category: 'PERMISSION',
      message: 'Moderation log channel is publicly accessible',
      userMessage: 'Please select a private staff channel.',
    });
  }

  return channel;
}