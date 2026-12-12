import { MessageFlags, type RepliableInteraction } from 'discord.js';

import { getUserErrorMessage } from '../../shared/utils/error.utils.js';

export async function respondWithError(
  interaction: RepliableInteraction,
  error: unknown,
): Promise<void> {
  const content = getUserErrorMessage(error);

  // Deferred command or ephemeral interaction.
  if (
    interaction.deferred &&
    !interaction.replied &&
    (interaction.isChatInputCommand() || interaction.ephemeral === true)
  ) {
    await interaction.editReply({
      content,
      embeds: [],
      components: [],
      allowedMentions: {
        parse: [],
      },
    });

    return;
  }

  // Interaction already acknowledged.
  if (interaction.replied || interaction.deferred) {
    await interaction.followUp({
      content,
      flags: MessageFlags.Ephemeral,
      allowedMentions: {
        parse: [],
      },
    });

    return;
  }

  // Interaction not yet acknowledged.
  await interaction.reply({
    content,
    flags: MessageFlags.Ephemeral,
    allowedMentions: {
      parse: [],
    },
  });
}
