import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { AnalysisModule } from './analysis/analysis.module.js';
import { CollectionModule } from './collection/collection.module.js';
import { validateEnv } from './shared/config/env.js';
import { DatabaseModule } from './shared/database/database.module.js';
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
})
export class AppModule {}
