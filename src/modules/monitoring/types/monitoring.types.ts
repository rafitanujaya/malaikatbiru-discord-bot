import type { HEALTH_STATUSES } from '../constants/monitoring.constants.js';

export type HealthStatus = (typeof HEALTH_STATUSES)[number];

export type HealthCheckResult = {
  readonly status: HealthStatus;
  readonly message?: string;
};

export type GatewayHealth = HealthCheckResult & {
  readonly connected: boolean;
  readonly latencyMs: number | null;
};

export type DatabaseHealth = HealthCheckResult & {
  readonly latencyMs: number | null;
};

export type ApplicationHealth = {
  readonly status: HealthStatus;
  readonly environment: string;
  readonly uptimeSeconds: number;
  readonly startedAt: Date;
  readonly gateway: GatewayHealth;
  readonly database: DatabaseHealth;
};

export type CpuMetrics = {
  readonly usagePercent: number;
  readonly logicalCores: number;
  readonly model: string;
  readonly status: HealthStatus;
};

export type ProcessMemoryMetrics = {
  readonly rssBytes: number;
  readonly heapUsedBytes: number;
  readonly heapTotalBytes: number;
  readonly externalBytes: number;
};

export type SystemMemoryMetrics = {
  readonly totalBytes: number;
  readonly freeBytes: number;
  readonly usedBytes: number;
  readonly usagePercent: number;
  readonly status: HealthStatus;
};

export type ResourceMetrics = {
  readonly cpu: CpuMetrics;
  readonly processMemory: ProcessMemoryMetrics;
  readonly systemMemory: SystemMemoryMetrics;
  readonly collectedAt: Date;
};

export type ModuleHealth = {
  readonly name: string;
  readonly label: string;
  readonly enabled: boolean | null;
  readonly status: HealthStatus;
  readonly message?: string;
};

export type MonitoringSnapshot = {
  readonly status: HealthStatus;
  readonly application: ApplicationHealth;
  readonly resources: ResourceMetrics;
  readonly modules: readonly ModuleHealth[];
  readonly collectedAt: Date;
};