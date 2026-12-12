import { MessageFlags, SlashCommandBuilder } from 'discord.js';

import type { BotCommand } from '../../../core/types/command.types.js';

import { AppError } from '../../../shared/errors/app.error.js';

import { createUserInfoEmbed } from '../templates/user-info.template.js';

export const userInfoCommand: BotCommand = {
  data: new SlashCommandBuilder()
    .setName('userinfo')
    .setDescription('View an adventurer profile')

    .addUserOption((option) =>
      option.setName('user').setDescription('Member to view').setRequired(false),
    ),

  async execute(interaction) {
    if (!interaction.inCachedGuild()) {
      throw new AppError({
        code: 'GUILD_REQUIRED',
        category: 'VALIDATION',
        message: 'User info command requires a guild',
        userMessage: 'This command can only be used in the server.',
      });
    }

    const user = interaction.options.getUser('user') ?? interaction.user;

    await interaction.deferReply({
      flags: MessageFlags.Ephemeral,
    });

    const member = await interaction.guild.members.fetch(user.id);

    const embed = createUserInfoEmbed(member);

    await interaction.editReply({
      embeds: [embed],

      allowedMentions: {
        parse: [],
      },
    });
  },
};
