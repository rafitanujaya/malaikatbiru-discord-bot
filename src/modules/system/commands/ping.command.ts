import { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';

import type { BotCommand } from '../../../core/types/command.types.js';
import { setTimeout as delay } from 'node:timers/promises';

export const pingCommand: BotCommand = {
  data: new SlashCommandBuilder().setName('ping').setDescription('Check Aoi connection latency'),

  async execute(interaction) {
  await interaction.deferReply();

  await delay(5000);

  await interaction.editReply({
    content: 'Execution completed successfully.',
  });
}
//   async execute(interaction) {
//     const latency = interaction.client.ws.ping;

//     const button = new ButtonBuilder()
//       .setCustomId('core:ping')
//       .setLabel('Check Latency')
//       .setStyle(ButtonStyle.Primary);

//     const row = new ActionRowBuilder<ButtonBuilder>().addComponents(button);

//     await interaction.reply({
//       content: `🏓 Pong! Gateway latency: ${latency}ms`,
//       components: [row],
//     });
//   },
};
