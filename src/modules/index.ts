import type { BotModule } from '../core/types/module.types.js';

import { systemModule } from './system/system.module.js';

export const modules: readonly BotModule[] = [systemModule];
