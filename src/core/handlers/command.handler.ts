import { MessageFlags, type ChatInputCommandInteraction, type Collection } from 'discord.js';

import type { BotCommand } from '../types/command.types.js';

import { logger } from '../../infrastructure/logger/logger.js';

import { serializeError } from '../../shared/utils/error.utils.js';
import { respondWithError } from '../utils/interaction-response.utils.js';
import { validatePermissions } from '../middleware/permission.middleware.js';

const commandLogger = logger.child({
  component: 'command-handler',
});

export async function handleCommand(
  interaction: ChatInputCommandInteraction,
  commands: Collection<string, BotCommand>,
): Promise<void> {
  const command = commands.get(interaction.commandName);

  if (!command) {
    commandLogger.warn({ command: interaction.commandName }, 'Command not found');

    await interaction.reply({
      content: 'This command is currently unavailable.',
      flags: MessageFlags.Ephemeral,
    });

    return;
  }

  const startedAt = performance.now();

  try {
    validatePermissions(interaction, command.permissions);

    await command.execute(interaction);

    commandLogger.debug(
      {
        command: interaction.commandName,
        guildId: interaction.guildId,
        durationMs: Math.round(performance.now() - startedAt),
      },
      'Command executed successfully',
    );
  } catch (error: unknown) {
    commandLogger.error(
      {
        command: interaction.commandName,
        interactionId: interaction.id,
        guildId: interaction.guildId,
        error: serializeError(error),
      },
      'Command execution failed',
    );

    await respondWithError(interaction, error);
  }
}
