import {
  MessageFlags,
  type RepliableInteraction,
} from 'discord.js';

import { getUserErrorMessage } from '../../shared/utils/error.utils.js';

export async function respondWithError(
  interaction: RepliableInteraction,
  error: unknown,
): Promise<void> {
  const content = getUserErrorMessage(error);

  if (interaction.replied || interaction.deferred) {
    await interaction.followUp({
      content,
      flags: MessageFlags.Ephemeral,
    });

    return;
  }

  await interaction.reply({
    content,
    flags: MessageFlags.Ephemeral,
  });
}