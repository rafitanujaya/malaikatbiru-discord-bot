import { logger } from '../../infrastructure/logger/logger.js';

import { AppError } from '../../shared/errors/app.error.js';

import { serializeError } from '../../shared/utils/error.utils.js';

type ShutdownHook = () => void | Promise<void>;

export class LifecycleManager {
  private readonly logger = logger.child({
    component: 'lifecycle-manager',
  });

  private readonly shutdownHooks = new Map<string, ShutdownHook>();

  private shutdownPromise: Promise<void> | undefined;

  registerShutdownHook(name: string, hook: ShutdownHook): void {
    if (this.shutdownPromise) {
      throw new AppError({
        code: 'LIFECYCLE_SHUTDOWN_STARTED',
        category: 'CONFLICT',
        message: 'Cannot register hook after shutdown has started',
      });
    }

    if (this.shutdownHooks.has(name)) {
      throw new AppError({
        code: 'DUPLICATE_SHUTDOWN_HOOK',
        category: 'CONFLICT',
        message: `Shutdown hook ${name} is already registered`,
      });
    }

    this.shutdownHooks.set(name, hook);
  }

  shutdown(): Promise<void> {
    this.shutdownPromise ??= Promise.resolve().then(() => this.executeShutdownHooks());

    return this.shutdownPromise;
  }

  private async executeShutdownHooks(): Promise<void> {
    const hooks = [...this.shutdownHooks.entries()].reverse();

    this.logger.debug(
      {
        hookCount: hooks.length,
      },
      'Executing shutdown hooks',
    );

    let failedCount = 0;

    for (const [name, hook] of hooks) {
      try {
        await hook();

        this.logger.debug(
          {
            hook: name,
          },
          'Shutdown hook completed',
        );
      } catch (error: unknown) {
        failedCount++;

        this.logger.error(
          {
            hook: name,
            error: serializeError(error),
          },
          'Shutdown hook failed',
        );
      }
    }

    this.shutdownHooks.clear();

    if (failedCount > 0) {
      throw new AppError({
        code: 'SHUTDOWN_HOOKS_FAILED',
        category: 'INTERNAL',
        message: `${failedCount} shutdown hooks failed`,
      });
    }
  }
}
