import type {
  ButtonInteraction,
  AnySelectMenuInteraction,
  ModalSubmitInteraction,
} from 'discord.js';
import type { PermissionRequirements } from './permission.types.js';

export interface ComponentInteractionMap {
  button: ButtonInteraction;
  select: AnySelectMenuInteraction;
  modal: ModalSubmitInteraction;
}

export type ComponentType = keyof ComponentInteractionMap;

export interface BotComponent<K extends ComponentType> {
  customId: string;
  type: K;
  permissions?: PermissionRequirements;

  execute(interaction: ComponentInteractionMap[K]): Promise<void>;
}

export type ComponentRegistry = {
  [K in ComponentType]: Map<string, BotComponent<K>>;
};
