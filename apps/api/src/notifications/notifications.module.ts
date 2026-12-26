import { setTimeout as wait } from 'node:timers/promises';
import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnalysisModule } from '../analysis/analysis.module.js';
import { FindMatchesUseCase } from '../analysis/application/use-cases/find-matches.use-case.js';
import { CollectSourcesUseCase } from '../collection/application/use-cases/collect-sources.use-case.js';
import { FindFirstOkRunsUseCase } from '../collection/application/use-cases/find-first-ok-runs.use-case.js';
import { FindSourceStatesUseCase } from '../collection/application/use-cases/find-source-states.use-case.js';
import { CollectionModule } from '../collection/collection.module.js';
import { ListOpeningsUseCase } from '../openings/application/use-cases/list-openings.use-case.js';
import { OpeningsModule } from '../openings/openings.module.js';
import type { Env } from '../shared/config/env.js';
import {
  NOTIFICATION_HISTORY,
  type NotificationHistory,
} from './application/ports/notification-history.port.js';
import { NOTIFIER, type Notifier } from './application/ports/notifier.port.js';
import { SendAlertsUseCase } from './application/use-cases/send-alerts.use-case.js';
import { NotificationOrmEntity } from './infrastructure/persistence/notification.orm-entity.js';
import { TypeOrmNotificationHistory } from './infrastructure/persistence/typeorm-notification-history.js';
import { TelegramNotifier } from './infrastructure/telegram/telegram-notifier.js';
import { AlertLogger } from './infrastructure/alert-logger.js';
import { ScheduledAlerts } from './presentation/scheduled-alerts.js';

/** Token of what makes the requests to Telegram. The tests replace it. */
export const TELEGRAM_FETCH = Symbol('TELEGRAM_FETCH');

@Module({
  imports: [
    TypeOrmModule.forFeature([NotificationOrmEntity]),
    OpeningsModule,
    CollectionModule,
    AnalysisModule,
  ],
  providers: [
    { provide: NOTIFICATION_HISTORY, useClass: TypeOrmNotificationHistory },
    { provide: TELEGRAM_FETCH, useFactory: () => fetch },
    {
      provide: NOTIFIER,
      inject: [ConfigService, TELEGRAM_FETCH],
      // Null without settings.
      useFactory: (
        config: ConfigService<Env, true>,
        telegramFetch: typeof fetch,
      ): Notifier | null => {
        const token = config.get('TELEGRAM_BOT_TOKEN', { infer: true });
        const chatId = config.get('TELEGRAM_CHAT_ID', { infer: true });
        if (!token || !chatId) return null;
        return new TelegramNotifier(
          { token, chatId },
          { fetch: telegramFetch },
        );
      },
    },
    {
      provide: SendAlertsUseCase,
      inject: [
        NOTIFIER,
        ListOpeningsUseCase,
        FindFirstOkRunsUseCase,
        FindSourceStatesUseCase,
        FindMatchesUseCase,
        CollectSourcesUseCase,
        NOTIFICATION_HISTORY,
      ],
      // Null without a notifier: the alerts are off and nothing is marked.
      useFactory: (
        notifier: Notifier | null,
        listOpenings: ListOpeningsUseCase,
        findFirstOkRuns: FindFirstOkRunsUseCase,
        findSourceStates: FindSourceStatesUseCase,
        findMatches: FindMatchesUseCase,
        collection: CollectSourcesUseCase,
        history: NotificationHistory,
      ): SendAlertsUseCase | null => {
        if (!notifier) return null;
        return new SendAlertsUseCase({
          listOpenings,
          findFirstOkRuns,
          findSourceStates,
          findMatches,
          collection,
          notifier,
          history,
          reporter: new AlertLogger(new Logger('SendAlerts')),
          now: () => new Date(),
          pause: wait,
        });
      },
    },
    ScheduledAlerts,
  ],
})
export class NotificationsModule {}
