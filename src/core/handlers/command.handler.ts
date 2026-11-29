import {
  MessageFlags,
  type ChatInputCommandInteraction,
  type Collection,
} from 'discord.js';

import type { BotCommand } from '../types/command.types.js';

import { logger } from '../../infrastructure/logger/logger.js';

const commandLogger = logger.child({
  component: 'command-handler',
});

export async function handleCommand(
  interaction: ChatInputCommandInteraction,
  commands: Collection<string, BotCommand>,
): Promise<void> {
  const command = commands.get(interaction.commandName);

  if (!command) {
    commandLogger.warn(
      { command: interaction.commandName },
      'Command not found',
    );

    await interaction.reply({
      content: 'This command is currently unavailable.',
      flags: MessageFlags.Ephemeral,
    });

    return;
  }

  const startedAt = performance.now();

  try {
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
        errorName:
          error instanceof Error ? error.name : 'UnknownError',
      },
      'Command execution failed',
    );

    const content = 'Something went wrong while executing this command.';

    if (interaction.replied) {
      await interaction.followUp({
        content,
        flags: MessageFlags.Ephemeral,
      });
    } else if (interaction.deferred) {
      await interaction.editReply({ content });
    } else {
      await interaction.reply({
        content,
        flags: MessageFlags.Ephemeral,
      });
    }
  }
}