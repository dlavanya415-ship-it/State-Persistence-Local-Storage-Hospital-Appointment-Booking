import type {TimingOperation, TimingStats} from '../domain/types';

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

export class TimingRecorder {
  private readonly totals: Record<
    TimingOperation,
    {count: number; sumMs: number; lastMs: number; minMs: number; maxMs: number}
  > = {
    read: {count: 0, sumMs: 0, lastMs: 0, minMs: Number.POSITIVE_INFINITY, maxMs: 0},
    write: {count: 0, sumMs: 0, lastMs: 0, minMs: Number.POSITIVE_INFINITY, maxMs: 0},
    validate: {count: 0, sumMs: 0, lastMs: 0, minMs: Number.POSITIVE_INFINITY, maxMs: 0},
  };

  public measure<T>(operation: TimingOperation, fn: () => T): T {
    const start = nowMs();
    try {
      return fn();
    } finally {
      const elapsed = Math.max(0, nowMs() - start);
      const bucket = this.totals[operation];
      bucket.count += 1;
      bucket.sumMs += elapsed;
      bucket.lastMs = elapsed;
      if (elapsed < bucket.minMs) bucket.minMs = elapsed;
      if (elapsed > bucket.maxMs) bucket.maxMs = elapsed;
    }
  }

  public snapshot(): Record<TimingOperation, TimingStats> {
    const format = (op: TimingOperation): TimingStats => {
      const b = this.totals[op];
      return {
        count: b.count,
        lastMs: Number(b.lastMs.toFixed(4)),
        avgMs: b.count === 0 ? 0 : Number((b.sumMs / b.count).toFixed(4)),
        minMs: b.count === 0 ? 0 : Number(b.minMs.toFixed(4)),
        maxMs: Number(b.maxMs.toFixed(4)),
      };
    };

    return {
      read: format('read'),
      write: format('write'),
      validate: format('validate'),
    };
  }

  public reset(): void {
    (['read', 'write', 'validate'] as TimingOperation[]).forEach((op) => {
      this.totals[op] = {
        count: 0,
        sumMs: 0,
        lastMs: 0,
        minMs: Number.POSITIVE_INFINITY,
        maxMs: 0,
      };
    });
  }
}
