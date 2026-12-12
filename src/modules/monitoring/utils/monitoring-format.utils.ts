export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return 'Unavailable';
  }

  if (bytes === 0) {
    return '0 B';
  }

  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];

  const index = Math.min(
    units.length - 1,
    Math.max(0, Math.floor(Math.log(bytes) / Math.log(1024))),
  );

  const value = bytes / 1024 ** index;
  const unit = units[index];

  return `${value.toFixed(index === 0 ? 0 : 1)} ${unit}`;
}

export function formatUptime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return 'Unavailable';
  }

  const total = Math.floor(seconds);

  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainingSeconds = total % 60;

  const parts: string[] = [];

  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (remainingSeconds > 0) parts.push(`${remainingSeconds}s`);

  return parts.length > 0 ? parts.join(' ') : '0s';
}

export function formatLatency(latencyMs: number | null): string {
  if (
    latencyMs === null ||
    !Number.isFinite(latencyMs) ||
    latencyMs < 0
  ) {
    return 'Unavailable';
  }

  return `${latencyMs.toFixed(2)} ms`;
}

export function formatPercentage(value: number): string {
  if (!Number.isFinite(value) || value < 0) {
    return 'Unavailable';
  }

  return `${value.toFixed(1)}%`;
}