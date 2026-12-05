export class ExecutionTracker {
  private accepting = true;

  private readonly active = new Set<Promise<void>>();

  get activeCount(): number {
    return this.active.size;
  }

  get isAccepting(): boolean {
    return this.accepting;
  }

  async run(
    execute: () => void | Promise<void>,
  ): Promise<void> {
    if (!this.accepting) {
      return;
    }

    const execution = Promise.resolve()
      .then(execute);

    this.active.add(execution);

    try {
      await execution;
    } finally {
      this.active.delete(execution);
    }
  }

  stopAccepting(): void {
    this.accepting = false;
  }

  async drain(): Promise<void> {
    await Promise.allSettled(this.active);
  }
}