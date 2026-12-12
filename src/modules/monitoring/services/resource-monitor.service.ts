import os from 'node:os';
import { performance } from 'node:perf_hooks';
import { setTimeout } from 'node:timers/promises';

import { MONITORING_THRESHOLDS } from '../constants/monitoring.constants.js';
import type {
  CpuMetrics,
  ProcessMemoryMetrics,
  ResourceMetrics,
  SystemMemoryMetrics,
} from '../types/monitoring.types.js';
import { evaluateThreshold } from '../utils/monitoring-health.utils.js';

export class ResourceMonitorService {
  private inFlight: Promise<ResourceMetrics> | null = null;

  collect(): Promise<ResourceMetrics> {
    if (this.inFlight) {
      return this.inFlight;
    }

    this.inFlight = this.collectMetrics().finally(() => {
      this.inFlight = null;
    });

    return this.inFlight;
  }

  private async collectMetrics(): Promise<ResourceMetrics> {
    const cpu = await this.collectCpuMetrics();
    const processMemory = this.collectProcessMemory();
    const systemMemory = this.collectSystemMemory();

    return {
      cpu,
      processMemory,
      systemMemory,
      collectedAt: new Date(),
    };
  }

  private async collectCpuMetrics(): Promise<CpuMetrics> {
    const logicalCores = Math.max(1, os.availableParallelism());
    const model = os.cpus()[0]?.model ?? 'Unknown CPU';

    const startedAt = performance.now();
    const initialUsage = process.cpuUsage();

    await setTimeout(MONITORING_THRESHOLDS.CPU_SAMPLE_INTERVAL_MS);

    const elapsedMicroseconds =
      (performance.now() - startedAt) * 1000;

    const usage = process.cpuUsage(initialUsage);
    const totalCpuTime = usage.user + usage.system;

    const usagePercent =
      elapsedMicroseconds > 0
        ? (totalCpuTime / elapsedMicroseconds / logicalCores) * 100
        : 0;

    const normalizedUsage = Math.min(
      100,
      Math.max(0, usagePercent),
    );

    return {
      usagePercent: normalizedUsage,
      logicalCores,
      model,
      status: evaluateThreshold(
        normalizedUsage,
        MONITORING_THRESHOLDS.CPU_WARNING_PERCENT,
        MONITORING_THRESHOLDS.CPU_CRITICAL_PERCENT,
      ),
    };
  }

  private collectProcessMemory(): ProcessMemoryMetrics {
    const memory = process.memoryUsage();

    return {
      rssBytes: memory.rss,
      heapUsedBytes: memory.heapUsed,
      heapTotalBytes: memory.heapTotal,
      externalBytes: memory.external,
    };
  }

  private collectSystemMemory(): SystemMemoryMetrics {
    const totalBytes = os.totalmem();
    const freeBytes = os.freemem();
    const usedBytes = Math.max(0, totalBytes - freeBytes);

    const usagePercent =
      totalBytes > 0 ? (usedBytes / totalBytes) * 100 : 0;

    return {
      totalBytes,
      freeBytes,
      usedBytes,
      usagePercent,
      status: evaluateThreshold(
        usagePercent,
        MONITORING_THRESHOLDS.MEMORY_WARNING_PERCENT,
        MONITORING_THRESHOLDS.MEMORY_CRITICAL_PERCENT,
      ),
    };
  }
}