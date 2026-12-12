import { performance } from 'node:perf_hooks';
import type { Client } from 'discord.js';
import { sql } from 'drizzle-orm';

import type { AppDatabase } from '../../../infrastructure/database/database.js';
import { logger } from '../../../infrastructure/logger/logger.js';
import {
  MONITORING_MODULE_NAME,
  MONITORING_THRESHOLDS,
} from '../constants/monitoring.constants.js';
import type {
  ApplicationHealth,
  DatabaseHealth,
  GatewayHealth,
} from '../types/monitoring.types.js';
import {
  aggregateHealthStatuses,
  evaluateThreshold,
} from '../utils/monitoring-health.utils.js';

export class ApplicationHealthService {
  private readonly logger = logger.child({
    module: MONITORING_MODULE_NAME,
    feature: 'application-health',
  });

  constructor(
    private readonly client: Client,
    private readonly database: AppDatabase,
  ) {}

  collect(): ApplicationHealth {
    const gateway = this.checkGateway();
    const database = this.checkDatabase();

    const uptimeSeconds = Math.floor(process.uptime());

    return {
      status: aggregateHealthStatuses([
        gateway.status,
        database.status,
      ]),
      environment: process.env.NODE_ENV ?? 'development',
      uptimeSeconds,
      startedAt: new Date(Date.now() - uptimeSeconds * 1000),
      gateway,
      database,
    };
  }

  private checkGateway(): GatewayHealth {
    if (!this.client.isReady()) {
      return {
        status: 'unhealthy',
        connected: false,
        latencyMs: null,
        message: 'Discord client is not ready',
      };
    }

    const latency = this.client.ws.ping;

    if (!Number.isFinite(latency) || latency < 0) {
      return {
        status: 'unknown',
        connected: true,
        latencyMs: null,
        message: 'Gateway latency is unavailable',
      };
    }

    const latencyMs = Math.round(latency);

    return {
      status: evaluateThreshold(
        latencyMs,
        MONITORING_THRESHOLDS.GATEWAY_LATENCY_WARNING_MS,
        MONITORING_THRESHOLDS.GATEWAY_LATENCY_CRITICAL_MS,
      ),
      connected: true,
      latencyMs,
    };
  }

  private checkDatabase(): DatabaseHealth {
    const startedAt = performance.now();

    try {
      this.database.get(sql`SELECT 1 AS healthy`);

      const latencyMs = performance.now() - startedAt;

      return {
        status: evaluateThreshold(
          latencyMs,
          MONITORING_THRESHOLDS.DATABASE_LATENCY_WARNING_MS,
          MONITORING_THRESHOLDS.DATABASE_LATENCY_CRITICAL_MS,
        ),
        latencyMs,
      };
    } catch {
      this.logger.warn('Database health check failed');

      return {
        status: 'unhealthy',
        latencyMs: null,
        message: 'Database health check failed',
      };
    }
  }
}