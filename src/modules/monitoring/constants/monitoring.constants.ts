export const MONITORING_MODULE_NAME = 'monitoring';

export const HEALTH_STATUSES = [
  'healthy',
  'degraded',
  'unhealthy',
  'disabled',
  'unknown',
] as const;

export const MONITORING_THRESHOLDS = {
  CPU_SAMPLE_INTERVAL_MS: 250,

  GATEWAY_LATENCY_WARNING_MS: 500,
  GATEWAY_LATENCY_CRITICAL_MS: 1500,

  DATABASE_LATENCY_WARNING_MS: 100,
  DATABASE_LATENCY_CRITICAL_MS: 1000,

  CPU_WARNING_PERCENT: 80,
  CPU_CRITICAL_PERCENT: 95,

  MEMORY_WARNING_PERCENT: 80,
  MEMORY_CRITICAL_PERCENT: 95,
} as const;

export const HEALTH_STATUS_DISPLAY = {
  healthy: {
    label: 'Healthy',
    emoji: '🟢',
    color: 0x22c55e,
  },
  degraded: {
    label: 'Degraded',
    emoji: '🟡',
    color: 0xeab308,
  },
  unhealthy: {
    label: 'Unhealthy',
    emoji: '🔴',
    color: 0xef4444,
  },
  disabled: {
    label: 'Disabled',
    emoji: '⚪',
    color: 0x94a3b8,
  },
  unknown: {
    label: 'Unknown',
    emoji: '⚫',
    color: 0x64748b,
  },
} as const satisfies Record<
  (typeof HEALTH_STATUSES)[number],
  {
    readonly label: string;
    readonly emoji: string;
    readonly color: number;
  }
>;

export const MONITORING_BRANDING = {
  AUTHOR: 'MALAIKAT BIRU — SYSTEM MONITORING',
  TITLE: '✦ Application Monitoring',
  FOOTER: 'Aoi • System Monitoring',
} as const;