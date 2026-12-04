import { MessageFlags } from 'discord.js';

import type {
  BotComponent,
  ComponentInteractionMap,
  ComponentType,
} from '../types/component.types.js';

import { logger } from '../../infrastructure/logger/logger.js';
import { serializeError } from '../../shared/utils/error.utils.js';
import { respondWithError } from '../utils/interaction-response.utils.js';
import { validatePermissions } from '../middleware/permission.middleware.js';

const componentLogger = logger.child({
  component: 'component-handler',
});

export async function handleComponent<K extends ComponentType>(
  interaction: ComponentInteractionMap[K],
  registry: Map<string, BotComponent<K>>,
): Promise<void> {
  const component = registry.get(interaction.customId);

  if (!component) {
    componentLogger.warn({ customId: interaction.customId }, 'Component not found');

    await interaction.reply({
      content: 'This component is no longer available.',
      flags: MessageFlags.Ephemeral,
    });

    return;
  }

  const startedAt = performance.now();

  try {
    validatePermissions(interaction, component.permissions);

    await component.execute(interaction);

    componentLogger.debug(
      {
        customId: interaction.customId,
        durationMs: Math.round(performance.now() - startedAt),
      },
      'Component executed successfully',
    );
  } catch (error: unknown) {
    componentLogger.error(
      {
        customId: interaction.customId,
        interactionId: interaction.id,
        guildId: interaction.guildId,
        error: serializeError(error),
      },
      'Component execution failed',
    );

    await respondWithError(interaction, error);
  }
}
