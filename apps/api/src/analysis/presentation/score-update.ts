import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { RescoreAnalysesUseCase } from '../application/use-cases/rescore-analyses.use-case.js';

/** Brings the stored scores to the current rules when the app starts. */
@Injectable()
export class ScoreUpdate implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ScoreUpdate.name);
  private running: Promise<void> | undefined;

  constructor(
    @Inject(RescoreAnalysesUseCase)
    private readonly rescoreAnalyses: Pick<RescoreAnalysesUseCase, 'execute'>,
  ) {}

  /** In the background, so the app does not wait for it. */
  onApplicationBootstrap(): void {
    this.running = this.update();
  }

  /** The database closes after this. */
  async onModuleDestroy(): Promise<void> {
    await this.running;
  }

  /** Never rejects: nobody waits for it. The next start tries again. */
  private async update(): Promise<void> {
    try {
      const { rescored, changed } = await this.rescoreAnalyses.execute();
      if (rescored === 0) return;
      this.logger.log(
        `The rules of the score changed: ${rescored} analyses computed again, ${changed} changed`,
      );
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `The stored scores were not computed again: ${reason}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }
}
