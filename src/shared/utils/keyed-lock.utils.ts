export class KeyedLock {
  private readonly queues = new Map<string, Promise<void>>();

  async run<T>(key: string, execute: () => Promise<T>): Promise<T> {
    const previous = this.queues.get(key) ?? Promise.resolve();

    const execution = previous.then(execute);

    const tail = execution.then(
      () => undefined,
      () => undefined,
    );

    this.queues.set(key, tail);

    try {
      return await execution;
    } finally {
      if (this.queues.get(key) === tail) {
        this.queues.delete(key);
      }
    }
  }
}
