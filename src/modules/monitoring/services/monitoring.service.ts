import type { Guild } from 'discord.js';

import type { MonitoringSnapshot } from '../types/monitoring.types.js';
import { aggregateHealthStatuses } from '../utils/monitoring-health.utils.js';
import type { ApplicationHealthService } from './application-health.service.js';
import type { ModuleHealthService } from './module-health.service.js';
import type { ResourceMonitorService } from './resource-monitor.service.js';

export class MonitoringService {
  constructor(
    private readonly applicationHealth: ApplicationHealthService,
    private readonly resourceMonitor: ResourceMonitorService,
    private readonly moduleHealth: ModuleHealthService,
  ) {}

  async collect(guild: Guild): Promise<MonitoringSnapshot> {
    const [application, resources, modules] = await Promise.all([
      Promise.resolve(this.applicationHealth.collect()),
      this.resourceMonitor.collect(),
      this.moduleHealth.collect(guild),
    ]);

    const status = aggregateHealthStatuses([
      application.status,
      ...modules.map((module) => module.status),
    ]);

    return {
      status,
      application,
      resources,
      modules,
      collectedAt: new Date(),
    };
  }
}