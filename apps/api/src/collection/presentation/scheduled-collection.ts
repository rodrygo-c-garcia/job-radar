import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { Env } from '../../shared/config/env.js';
import { CollectSourcesUseCase } from '../application/use-cases/collect-sources.use-case.js';

export const COLLECTION_JOB = 'collection';

/**
 * Looks for due sources when the app starts and every 5 minutes. A timer at the
 * scheduled times would miss the ones that pass while the computer sleeps.
 */
@Injectable()
export class ScheduledCollection
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(ScheduledCollection.name);
  private readonly enabled: boolean;

  constructor(
    private readonly collectSources: CollectSourcesUseCase,
    config: ConfigService<Env, true>,
  ) {
    this.enabled = config.get('COLLECTION_ENABLED', { infer: true });
  }

  /** Catches up in the background, so the app does not wait for the sources. */
  onApplicationBootstrap(): void {
    if (!this.enabled) this.logger.log('The collection is turned off');
    void this.collectDue();
  }

  /** Never rejects: nobody waits for a collection in the background. */
  @Cron(CronExpression.EVERY_5_MINUTES, { name: COLLECTION_JOB })
  async collectDue(): Promise<void> {
    if (!this.enabled) return;
    try {
      await this.collectSources.execute();
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `The collection stopped: ${reason}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  /** The database closes after this, so the current source can be saved. */
  async onModuleDestroy(): Promise<void> {
    await this.collectSources.stop();
  }
}
