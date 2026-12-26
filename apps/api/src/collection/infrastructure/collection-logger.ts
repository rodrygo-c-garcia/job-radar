import type { Logger } from '@nestjs/common';
import type { CollectionReporter } from '../application/ports/collection-reporter.port.js';
import { SourceReadError } from '../application/ports/job-source.port.js';
import type { SourceCollection } from '../application/use-cases/collect-source.use-case.js';

/** Writes a collection to the log, one line per source. */
export class CollectionLogger implements CollectionReporter {
  constructor(
    private readonly logger: Pick<Logger, 'log' | 'warn' | 'error'>,
  ) {}

  collected({ run, cause }: SourceCollection): void {
    const seconds = (run.finishedAt.getTime() - run.startedAt.getTime()) / 1000;
    const line = `${run.sourceId} ${run.status}: found ${run.found}, new ${run.added}, closed ${run.closed}, in ${seconds.toFixed(1)} s`;

    if (run.status === 'ok') {
      this.logger.log(line);
    } else if (run.status === 'empty') {
      this.logger.warn(line);
    } else {
      const failure = `${line}. Error: ${oneLine(run.error ?? 'unknown')}`;
      if (cause instanceof SourceReadError) this.logger.warn(failure);
      else this.logger.error(failure, stackOf(cause));
    }
  }

  historyFailed(sourceId: string, error: unknown): void {
    const reason = error instanceof Error ? error.message : String(error);
    this.logger.error(
      `${sourceId}: its run history could not be read or saved. Error: ${oneLine(reason)}`,
      stackOf(error),
    );
  }

  stopped(sourceId: string): void {
    this.logger.log(
      `${sourceId} stopped before its end. The next start reads it again`,
    );
  }

  skipped(): void {
    this.logger.warn('Collection skipped: another one is still running');
  }
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Only the stack: a database error also holds the values of its query. */
function stackOf(error: unknown): string | undefined {
  return error instanceof Error ? error.stack : undefined;
}
