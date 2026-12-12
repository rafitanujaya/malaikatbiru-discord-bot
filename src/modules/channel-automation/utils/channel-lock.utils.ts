export class ChannelLock {
  private readonly queues = new Map<string, Promise<void>>();

  async run<T>(channelId: string, execute: () => Promise<T>): Promise<T> {
    const previous = this.queues.get(channelId) ?? Promise.resolve();

    const execution = previous.then(execute);

    const tail = execution.then(
      () => undefined,
      () => undefined,
    );

    this.queues.set(channelId, tail);

    try {
      return await execution;
    } finally {
      if (this.queues.get(channelId) === tail) {
        this.queues.delete(channelId);
      }
    }
  }
}
