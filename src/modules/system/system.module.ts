import type { BotModule } from '../../core/types/module.types.js';

import { pingCommand } from './commands/ping.command.js';
import { pingButton } from './components/ping.button.js';

export const systemModule: BotModule = {
  name: 'system',
  configurable: false,

  register(context) {
    context.registerCommand(pingCommand);
    context.registerComponent(pingButton);
  },
};
