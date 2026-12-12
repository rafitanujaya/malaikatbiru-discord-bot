import { EmbedBuilder } from 'discord.js';
import {
  HEALTH_STATUS_DISPLAY,
  MONITORING_BRANDING,
} from '../constants/monitoring.constants.js';
import type {
  HealthStatus,
  MonitoringSnapshot,
} from '../types/monitoring.types.js';
import {
  formatBytes,
  formatLatency,
  formatPercentage,
  formatUptime,
} from '../utils/monitoring-format.utils.js';

function formatHealthStatus(status: HealthStatus): string {
  const display = HEALTH_STATUS_DISPLAY[status];

  return `${display.emoji} ${display.label}`;
}

export function createMonitoringEmbed(
  snapshot: MonitoringSnapshot,
): EmbedBuilder {
  const { application, resources, modules } = snapshot;

  const display = HEALTH_STATUS_DISPLAY[snapshot.status];

  const applicationHealth = [
    `**Status:** ${formatHealthStatus(application.status)}`,
    `**Environment:** ${application.environment}`,
    `**Uptime:** ${formatUptime(application.uptimeSeconds)}`,
    `**Gateway:** ${formatHealthStatus(application.gateway.status)}`,
    `**Gateway Latency:** ${formatLatency(application.gateway.latencyMs)}`,
    `**Database:** ${formatHealthStatus(application.database.status)}`,
    `**Database Latency:** ${formatLatency(application.database.latencyMs)}`,
  ].join('\n');

  const resourceUsage = [
    `**CPU:** ${formatPercentage(resources.cpu.usagePercent)}`,
    `**Available Cores:** ${resources.cpu.logicalCores}`,
    `**Process Memory:** ${formatBytes(resources.processMemory.rssBytes)}`,
    `**Heap:** ${formatBytes(resources.processMemory.heapUsedBytes)} / ${formatBytes(resources.processMemory.heapTotalBytes)}`,
    `**System Memory:** ${formatBytes(resources.systemMemory.usedBytes)} / ${formatBytes(resources.systemMemory.totalBytes)}`,
    `**Memory Usage:** ${formatPercentage(resources.systemMemory.usagePercent)}`,
  ].join('\n');

  const moduleHealth = modules
    .map((module) => {
      const status = formatHealthStatus(module.status);

      const details =
        module.message &&
        ['degraded', 'unhealthy', 'unknown'].includes(module.status)
          ? `\n-# ${module.message}`
          : '';

      return `**${module.label}:** ${status}${details}`;
    })
    .join('\n');

  return new EmbedBuilder()
    .setAuthor({ name: MONITORING_BRANDING.AUTHOR })
    .setTitle(MONITORING_BRANDING.TITLE)
    .setColor(display.color)
    .setDescription(`**Overall Status:** ${formatHealthStatus(snapshot.status)}`)
    .addFields(
      {
        name: 'Application Health',
        value: applicationHealth,
      },
      {
        name: 'Resource Usage',
        value: resourceUsage,
      },
      {
        name: 'Module Health',
        value: moduleHealth || 'No modules available.',
      },
    )
    .setFooter({ text: MONITORING_BRANDING.FOOTER })
    .setTimestamp(snapshot.collectedAt);
}