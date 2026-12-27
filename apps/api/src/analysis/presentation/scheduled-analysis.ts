import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AnalyzeOpeningsUseCase } from '../application/use-cases/analyze-openings.use-case.js';

export const ANALYSIS_JOB = 'analysis';

/**
 * A request takes a few seconds, and 60 at most. Docker Compose gives 1 minute
 * to stop everything, and the source (30 s) and the message (10 s) of that
 * moment are awaited too, one after another.
 */
const SHUTDOWN_PATIENCE_MS = 15_000;

/** Looks for openings without analysis every minute. `ProfileCheck` says if it is on. */
@Injectable()
export class ScheduledAnalysis implements OnModuleDestroy {
  private readonly logger = new Logger(ScheduledAnalysis.name);

  constructor(
    /** Null when the analysis is off. */
    @Inject(AnalyzeOpeningsUseCase)
    private readonly analyzeOpenings: Pick<
      AnalyzeOpeningsUseCase,
      'execute' | 'stop'
    > | null,
  ) {}

  /** Never rejects: nobody waits for the analysis in the background. */
  @Cron(CronExpression.EVERY_MINUTE, { name: ANALYSIS_JOB })
  async analyzePending(): Promise<void> {
    try {
      await this.analyzeOpenings?.execute();
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `The analysis stopped until the next check: ${reason}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  /** The database closes after this, so the current reading can be saved. */
  async onModuleDestroy(): Promise<void> {
    await this.analyzeOpenings?.stop(SHUTDOWN_PATIENCE_MS);
  }
}
