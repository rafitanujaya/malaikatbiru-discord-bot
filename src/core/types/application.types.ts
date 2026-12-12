import type { Client } from 'discord.js';
import type { ConfigurationService } from '../../modules/configurations/services/configuration.service.js';
import type { Scheduler } from '../scheduler/cheduler.js';
import type { AppDatabase } from '../../infrastructure/database/database.js';
import type { LifecycleManager } from '../lifecycle/lifecycle-manager.js';
import type { ExecutionTracker } from '../lifecycle/execution-tracker.js';

export interface ApplicationServices {
  readonly client: Client;
  readonly database: AppDatabase;
  readonly configuration: ConfigurationService;
  readonly scheduler: Scheduler;
  readonly lifecycle: LifecycleManager;
  readonly tracker: ExecutionTracker;
}
