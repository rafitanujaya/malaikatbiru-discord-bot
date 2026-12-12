import {
  ChannelType,
  PermissionFlagsBits,
  TextChannel,
  type CategoryChannel,
  type Guild,
  type VoiceChannel,
} from 'discord.js';

import { AppError } from '../../../shared/errors/app.error.js';

export async function validateVoiceCategory(
  guild: Guild,
  categoryId: string,
): Promise<CategoryChannel> {
  const category = await guild.channels.fetch(categoryId);

  if (!category || category.type !== ChannelType.GuildCategory || category.guildId !== guild.id) {
    throw new AppError({
      code: 'VOICE_INVALID_CATEGORY',
      category: 'VALIDATION',
      message: 'Configured voice category is invalid',
      userMessage: 'Please select a valid voice category.',
    });
  }

  const botMember = guild.members.me ?? (await guild.members.fetchMe());

  const permissions = category.permissionsFor(botMember);

  if (
    !permissions?.has([
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.ManageChannels,
      PermissionFlagsBits.ManageRoles,
      PermissionFlagsBits.Connect,
      PermissionFlagsBits.MoveMembers,
    ])
  ) {
    throw new AppError({
      code: 'VOICE_CATEGORY_PERMISSION_DENIED',
      category: 'PERMISSION',
      message: `Missing voice permissions in category ${categoryId}`,
      userMessage: 'Aoi does not have the required permissions in the voice category.',
    });
  }

  return category;
}

export async function validateVoiceTrigger(guild: Guild, channelId: string): Promise<VoiceChannel> {
  const channel = await guild.channels.fetch(channelId);

  if (!channel || channel.type !== ChannelType.GuildVoice || channel.guildId !== guild.id) {
    throw new AppError({
      code: 'VOICE_INVALID_TRIGGER_CHANNEL',
      category: 'VALIDATION',
      message: 'Configured voice trigger channel is invalid',
    });
  }

  const botMember = guild.members.me ?? (await guild.members.fetchMe());

  const permissions = channel.permissionsFor(botMember);

  if (!permissions?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.MoveMembers])) {
    throw new AppError({
      code: 'VOICE_TRIGGER_PERMISSION_DENIED',
      category: 'PERMISSION',
      message: `Missing permissions in voice trigger ${channelId}`,
    });
  }

  return channel;
}

export async function validateVoiceControlChannel(
  guild: Guild,
  channelId: string,
): Promise<TextChannel> {
  const channel = await guild.channels.fetch(channelId, { force: true });

  if (!channel || channel.type !== ChannelType.GuildText || channel.guildId !== guild.id) {
    throw new AppError({
      code: 'VOICE_INVALID_CONTROL_CHANNEL',
      category: 'VALIDATION',
      message: 'Configured voice control channel is invalid',
      userMessage: 'Please select a valid text channel for the voice control panel.',
    });
  }

  const botMember = guild.members.me ?? (await guild.members.fetchMe());

  const permissions = channel.permissionsFor(botMember);

  if (
    !permissions?.has([
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.EmbedLinks,
      PermissionFlagsBits.ReadMessageHistory,
    ])
  ) {
    throw new AppError({
      code: 'VOICE_CONTROL_CHANNEL_PERMISSION_DENIED',
      category: 'PERMISSION',
      message: `Missing voice panel permissions in channel ${channelId}`,
      userMessage: 'Aoi does not have the required permissions in the control channel.',
    });
  }

  return channel;
}
