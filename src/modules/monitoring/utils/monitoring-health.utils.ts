import type { HealthStatus } from '../types/monitoring.types.js';

export function evaluateThreshold(
  value: number,
  warningThreshold: number,
  criticalThreshold: number,
): HealthStatus {
  if (!Number.isFinite(value) || value < 0) {
    return 'unknown';
  }

  if (value >= criticalThreshold) {
    return 'unhealthy';
  }

  if (value >= warningThreshold) {
    return 'degraded';
  }

  return 'healthy';
}

export function aggregateHealthStatuses(
  statuses: readonly HealthStatus[],
): HealthStatus {
  const activeStatuses = statuses.filter(
    (status) => status !== 'disabled',
  );

  if (activeStatuses.length === 0) {
    return 'unknown';
  }

  if (activeStatuses.includes('unhealthy')) {
    return 'unhealthy';
  }

  if (activeStatuses.includes('degraded')) {
    return 'degraded';
  }

  if (activeStatuses.includes('unknown')) {
    return 'unknown';
  }

  return 'healthy';
}