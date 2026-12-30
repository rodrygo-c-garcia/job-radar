import type { JobSource } from '../../src/collection/application/ports/job-source.port.js';
import { defer } from './deferred.js';

/** A source that answers when the test says so. It never uses the network. */
export class ControlledSource implements JobSource {
  reads = 0;
  private readonly start = defer<void>();
  private readonly answer = defer<[]>();

  constructor(
    readonly id: string,
    readonly country: string | null = null,
  ) {}

  get name(): string {
    return `${this.id}.example.com`;
  }

  /** Resolves when the source is read for the first time. */
  get started(): Promise<void> {
    return this.start.promise;
  }

  fetchOpenings(): Promise<[]> {
    this.reads++;
    this.start.resolve();
    return this.answer.promise;
  }

  /** Answers this read and the next ones with zero openings. */
  finish(): void {
    this.answer.resolve([]);
  }

  fail(error: Error): void {
    this.answer.reject(error);
  }
}
