export interface ScheduledTask {
  readonly name: string;

  readonly intervalMs: number;

  readonly runOnStart?: boolean;

  execute(): void | Promise<void>;
}
