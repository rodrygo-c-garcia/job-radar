import { setTimeout as wait } from 'node:timers/promises';
import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CollectSourcesUseCase } from '../collection/application/use-cases/collect-sources.use-case.js';
import { FindFirstOkRunsUseCase } from '../collection/application/use-cases/find-first-ok-runs.use-case.js';
import { FindSourceStatesUseCase } from '../collection/application/use-cases/find-source-states.use-case.js';
import { CollectionModule } from '../collection/collection.module.js';
import { ListOpeningsUseCase } from '../openings/application/use-cases/list-openings.use-case.js';
import { OpeningsModule } from '../openings/openings.module.js';
import type { Env } from '../shared/config/env.js';
import type { NotificationHistory } from './application/notification-history.js';
import { SendAlerts } from './application/send-alerts.js';
import { NotificationEntity } from './infrastructure/notification.entity.js';
import { TelegramNotifier } from './infrastructure/telegram/telegram-notifier.js';
import { TypeOrmNotificationHistory } from './infrastructure/typeorm-notification-history.js';
import { AlertLogger } from './presentation/alert-logger.js';
import { ScheduledAlerts } from './presentation/scheduled-alerts.js';

/** Token of what makes the requests to Telegram. The tests replace it. */
export const TELEGRAM_FETCH = Symbol('TELEGRAM_FETCH');

@Module({
  imports: [
    TypeOrmModule.forFeature([NotificationEntity]),
    OpeningsModule,
    CollectionModule,
  ],
  providers: [
    TypeOrmNotificationHistory,
    { provide: TELEGRAM_FETCH, useFactory: () => fetch },
    {
      provide: SendAlerts,
      inject: [
        ConfigService,
        TELEGRAM_FETCH,
        ListOpeningsUseCase,
        FindFirstOkRunsUseCase,
        FindSourceStatesUseCase,
        CollectSourcesUseCase,
        TypeOrmNotificationHistory,
      ],
      // Null without settings: the alerts are off and nothing is marked.
      useFactory: (
        config: ConfigService<Env, true>,
        telegramFetch: typeof fetch,
        listOpenings: ListOpeningsUseCase,
        findFirstOkRuns: FindFirstOkRunsUseCase,
        findSourceStates: FindSourceStatesUseCase,
        collection: CollectSourcesUseCase,
        history: NotificationHistory,
      ): SendAlerts | null => {
        const token = config.get('TELEGRAM_BOT_TOKEN', { infer: true });
        const chatId = config.get('TELEGRAM_CHAT_ID', { infer: true });
        if (!token || !chatId) return null;
        return new SendAlerts({
          listOpenings,
          findFirstOkRuns,
          findSourceStates,
          collection,
          notifier: new TelegramNotifier(
            { token, chatId },
            { fetch: telegramFetch },
          ),
          history,
          reporter: new AlertLogger(new Logger(SendAlerts.name)),
          now: () => new Date(),
          pause: wait,
        });
      },
    },
    ScheduledAlerts,
  ],
})
export class NotificationsModule {}
