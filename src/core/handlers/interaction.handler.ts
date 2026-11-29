import {
  MessageFlags,
  type Interaction,
  type Collection,
} from 'discord.js';

import type { BotCommand } from '../types/command.types.js';
import type { ComponentRegistry } from '../types/component.types.js';

import { env } from '../../config/env.js';

import { handleCommand } from './command.handler.js';
import { handleComponent } from './component.handler.js';

export async function handleInteraction(
  interaction: Interaction,
  commands: Collection<string, BotCommand>,
  components: ComponentRegistry,
): Promise<void> {
  if (interaction.guildId !== env.DISCORD_GUILD_ID) {
    if (interaction.isRepliable()) {
      await interaction.reply({
        content: 'Aoi is not available in this server.',
        flags: MessageFlags.Ephemeral,
      });
    }

    return;
  }

  if (interaction.isChatInputCommand()) {
    await handleCommand(interaction, commands);
    return;
  }

  if (interaction.isButton()) {
    await handleComponent<'button'>(
      interaction,
      components.button,
    );
    return;
  }

  if (interaction.isAnySelectMenu()) {
    await handleComponent<'select'>(
      interaction,
      components.select,
    );
    return;
  }

  if (interaction.isModalSubmit()) {
    await handleComponent<'modal'>(
      interaction,
      components.modal,
    );
  }
}