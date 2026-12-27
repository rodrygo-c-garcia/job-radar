import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { AnalysisModule } from './analysis/analysis.module.js';
import { CollectionModule } from './collection/collection.module.js';
import { validateEnv } from './shared/config/env.js';
import { DatabaseModule } from './shared/database/database.module.js';
import { HostCheck } from './shared/security/host-check.js';
import { PanelRequestGuard } from './shared/security/panel-request.guard.js';
import { HealthModule } from './health/health.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { OpeningsModule } from './openings/openings.module.js';

/** Loads and checks the settings. The end-to-end tests load them the same way. */
export const settingsModule = ConfigModule.forRoot({
  isGlobal: true,
  envFilePath: join(import.meta.dirname, '../../../.env'),
  validate: validateEnv,
});

@Module({
  imports: [
    settingsModule,
    ScheduleModule.forRoot(),
    DatabaseModule,
    HealthModule,
    OpeningsModule,
    CollectionModule,
    NotificationsModule,
    AnalysisModule,
  ],
  // For every endpoint, so a new one cannot forget them.
  providers: [HostCheck, { provide: APP_GUARD, useClass: PanelRequestGuard }],
})
export class AppModule {}
