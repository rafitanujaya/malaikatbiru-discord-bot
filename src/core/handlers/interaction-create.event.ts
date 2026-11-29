import { Events, type Collection } from 'discord.js';

import type { BotEvent } from '../types/event.types.js';
import type { BotCommand } from '../types/command.types.js';
import type { ComponentRegistry } from '../types/component.types.js';

import { handleInteraction } from '../handlers/interaction.handler.js';

export function createInteractionEvent(
  commands: Collection<string, BotCommand>,
  components: ComponentRegistry,
): BotEvent<Events.InteractionCreate> {
  return {
    name: Events.InteractionCreate,

    async execute(interaction) {
      await handleInteraction(
        interaction,
        commands,
        components,
      );
    },
  };
}