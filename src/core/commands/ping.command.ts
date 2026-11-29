import {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from 'discord.js';

import type { BotCommand } from '../types/command.types.js';

export const pingCommand: BotCommand = {
  data: new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Check Aoi connection latency'),

  async execute(interaction) {
    const latency = interaction.client.ws.ping;

    const button = new ButtonBuilder()
      .setCustomId('core:ping')
      .setLabel('Check Latency')
      .setStyle(ButtonStyle.Primary);

    const row = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(button);

    await interaction.reply({
      content: `🏓 Pong! Gateway latency: ${latency}ms`,
      components: [row],
    });
  },
};