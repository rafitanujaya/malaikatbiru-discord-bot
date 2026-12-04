import type {
  ChatInputCommandInteraction,
  RESTPostAPIChatInputApplicationCommandsJSONBody,
} from 'discord.js';
import type { PermissionRequirements } from './permission.types.js';

export interface BotCommand {
  data: {
    name: string;
    toJSON(): RESTPostAPIChatInputApplicationCommandsJSONBody;
  };

  permissions?: PermissionRequirements;

  execute(interaction: ChatInputCommandInteraction): Promise<void>;
}
