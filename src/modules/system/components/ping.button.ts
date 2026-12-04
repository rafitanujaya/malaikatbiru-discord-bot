import { MessageFlags } from 'discord.js';

import type { BotComponent } from '../../../core/types/component.types.js';

export const pingButton: BotComponent<'button'> = {
  customId: 'core:ping',
  type: 'button',

  async execute(interaction) {
    const latency = interaction.client.ws.ping;

    await interaction.reply({
      content: `🏓 Current gateway latency: ${latency}ms`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
