import { logger } from '../../infrastructure/logger/logger.js';

import { serializeError } from '../../shared/utils/error.utils.js';

import type { ExecutionTracker } from '../lifecycle/execution-tracker.js';

import type { ScheduledTask } from './scheduler.types.js';

interface TaskState {
  readonly task: ScheduledTask;

  timer: ReturnType<typeof setTimeout> | undefined;
}

export class Scheduler {
  private readonly logger = logger.child({
    component: 'scheduler',
  });

  private readonly tasks = new Map<string, TaskState>();

  private running = false;

  private stopped = false;

  constructor(private readonly tracker: ExecutionTracker) {}

  register(task: ScheduledTask): void {
    if (this.running || this.stopped) {
      throw new Error('Cannot register tasks after scheduler lifecycle has started');
    }

    if (!task.name.trim()) {
      throw new Error('Scheduled task name is required');
    }

    if (this.tasks.has(task.name)) {
      throw new Error(`Duplicate scheduled task: ${task.name}`);
    }

    if (
      !Number.isSafeInteger(task.intervalMs) ||
      task.intervalMs <= 0 ||
      task.intervalMs > 2_147_483_647
    ) {
      throw new Error(`Invalid interval for scheduled task: ${task.name}`);
    }

    this.tasks.set(task.name, {
      task,
      timer: undefined,
    });

    this.logger.debug(
      {
        task: task.name,
        intervalMs: task.intervalMs,
        runOnStart: task.runOnStart ?? false,
      },
      'Scheduled task registered',
    );
  }

  start(): void {
    if (this.running || this.stopped) {
      return;
    }

    this.running = true;

    this.logger.info(
      {
        tasks: this.tasks.size,
      },
      'Scheduler started',
    );

    for (const state of this.tasks.values()) {
      const delay = state.task.runOnStart ? 0 : state.task.intervalMs;

      this.schedule(state, delay);
    }
  }

  stop(): void {
    if (this.stopped) {
      return;
    }

    this.running = false;
    this.stopped = true;

    for (const state of this.tasks.values()) {
      if (state.timer !== undefined) {
        clearTimeout(state.timer);

        state.timer = undefined;
      }
    }

    this.logger.info('Scheduler stopped');
  }

  private schedule(state: TaskState, delay: number): void {
    if (!this.running) {
      return;
    }

    state.timer = setTimeout(() => {
      state.timer = undefined;

      void this.execute(state);
    }, delay);
  }

  private async execute(state: TaskState): Promise<void> {
    if (!this.running) {
      return;
    }

    const { task } = state;

    try {
      await this.tracker.run(async () => {
        const startedAt = performance.now();

        this.logger.debug(
          {
            task: task.name,
          },
          'Scheduled task started',
        );

        try {
          await task.execute();

          this.logger.debug(
            {
              task: task.name,
              durationMs: Math.round(performance.now() - startedAt),
            },
            'Scheduled task completed',
          );
        } catch (error: unknown) {
          this.logger.error(
            {
              task: task.name,
              durationMs: Math.round(performance.now() - startedAt),
              error: serializeError(error),
            },
            'Scheduled task execution failed',
          );
        }
      });
    } catch (error: unknown) {
      this.logger.error(
        {
          task: task.name,
          error: serializeError(error),
        },
        'Scheduled task tracking failed',
      );
    } finally {
      if (this.running) {
        this.schedule(state, task.intervalMs);
      }
    }
  }
}
