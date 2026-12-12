import type { ApplicationServices } from '../../core/types/application.types.js';
import type { BotModule } from '../../core/types/module.types.js';
import { createMonitorCommand } from './commands/monitor.command.js';
import { MONITORING_MODULE_NAME } from './constants/monitoring.constants.js';
import { ApplicationHealthService } from './services/application-health.service.js';
import { ModuleHealthService } from './services/module-health.service.js';
import { MonitoringService } from './services/monitoring.service.js';
import { ResourceMonitorService } from './services/resource-monitor.service.js';

export function createMonitoringModule(
  services: ApplicationServices,
): BotModule {
  const applicationHealth = new ApplicationHealthService(
    services.client,
    services.database,
  );

  const resourceMonitor = new ResourceMonitorService();

  const moduleHealth = new ModuleHealthService(
    services.client,
    services.configuration,
  );

  const monitoring = new MonitoringService(
    applicationHealth,
    resourceMonitor,
    moduleHealth,
  );

  return {
    name: MONITORING_MODULE_NAME,
    configurable: false,

    register(context) {
      context.registerCommand(createMonitorCommand(monitoring));
    },
  };
}