import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SendAlertsUseCase } from '../application/use-cases/send-alerts.use-case.js';

export const ALERTS_JOB = 'alerts';

/** Looks for pending alerts every minute. */
@Injectable()
export class ScheduledAlerts
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(ScheduledAlerts.name);

  constructor(
    /** Null when the alerts are off. */
    @Inject(SendAlertsUseCase)
    private readonly sendAlerts: Pick<
      SendAlertsUseCase,
      'execute' | 'stop'
    > | null,
  ) {}

  onApplicationBootstrap(): void {
    if (this.sendAlerts) return;
    this.logger.warn(
      'The alerts are off: TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are not set',
    );
  }

  /** Never rejects: nobody waits for the alerts in the background. */
  @Cron(CronExpression.EVERY_MINUTE, { name: ALERTS_JOB })
  async sendPending(): Promise<void> {
    try {
      await this.sendAlerts?.execute();
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `The alerts stopped until the next check: ${reason}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  /** The database closes after this, so the current message can be saved. */
  async onModuleDestroy(): Promise<void> {
    await this.sendAlerts?.stop();
  }
}
