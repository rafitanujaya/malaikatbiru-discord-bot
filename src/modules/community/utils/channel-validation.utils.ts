import { ChannelType, PermissionFlagsBits, type Guild, type TextChannel } from 'discord.js';

import { AppError } from '../../../shared/errors/app.error.js';

export type CommunityMessageType = 'welcome' | 'goodbye';

export async function validateCommunityChannel(
  guild: Guild,
  channelId: string,
  type: CommunityMessageType,
): Promise<TextChannel> {
  const channel = await guild.channels.fetch(channelId);

  if (!channel || channel.guildId !== guild.id || channel.type !== ChannelType.GuildText) {
    throw new AppError({
      code: 'COMMUNITY_CHANNEL_INVALID',
      category: 'VALIDATION',
      message: 'Invalid community text channel',
      userMessage: 'Please select a valid text channel.',
    });
  }

  const botMember = guild.members.me ?? (await guild.members.fetchMe());

  const permissions = channel.permissionsFor(botMember);

  const requiredPermissions = [
    {
      flag: PermissionFlagsBits.ViewChannel,
      name: 'View Channel',
    },
    {
      flag: PermissionFlagsBits.SendMessages,
      name: 'Send Messages',
    },
  ];

  if (type === 'welcome') {
    requiredPermissions.push({
      flag: PermissionFlagsBits.EmbedLinks,
      name: 'Embed Links',
    });
  }

  const missingPermissions = requiredPermissions
    .filter(({ flag }) => !permissions.has(flag))
    .map(({ name }) => name);

  if (missingPermissions.length > 0) {
    throw new AppError({
      code: 'COMMUNITY_CHANNEL_PERMISSION_DENIED',
      category: 'PERMISSION',
      message: `Missing channel permissions: ${missingPermissions.join(', ')}`,
      userMessage: `Aoi is missing permissions in <#${channel.id}>: ${missingPermissions.join(', ')}.`,
    });
  }

  return channel;
}
