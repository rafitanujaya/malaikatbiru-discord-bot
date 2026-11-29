import type {
  ButtonInteraction,
  AnySelectMenuInteraction,
  ModalSubmitInteraction,
} from 'discord.js';

export interface ComponentInteractionMap {
  button: ButtonInteraction;
  select: AnySelectMenuInteraction;
  modal: ModalSubmitInteraction;
}

export type ComponentType = keyof ComponentInteractionMap;

export interface BotComponent<K extends ComponentType> {
  customId: string;
  type: K;

  execute(
    interaction: ComponentInteractionMap[K],
  ): Promise<void>;
}

export type ComponentRegistry = {
  [K in ComponentType]: Map<string, BotComponent<K>>;
};