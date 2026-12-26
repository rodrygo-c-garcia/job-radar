import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CountOpenOpeningsUseCase } from '../openings/application/use-cases/count-open-openings.use-case.js';
import { FindStoredOpeningsUseCase } from '../openings/application/use-cases/find-stored-openings.use-case.js';
import { RegisterOpeningsUseCase } from '../openings/application/use-cases/register-openings.use-case.js';
import { OpeningsModule } from '../openings/openings.module.js';
import type { Env } from '../shared/config/env.js';
import type { CollectionReporter } from './application/ports/collection-reporter.port.js';
import {
  DISCARDED_TITLE_REPOSITORY,
  type DiscardedTitleRepository,
} from './application/ports/discarded-title-repository.port.js';
import {
  JOB_SOURCES,
  type JobSource,
} from './application/ports/job-source.port.js';
import {
  SOURCE_RUN_REPOSITORY,
  type SourceRunRepository,
} from './application/ports/source-run-repository.port.js';
import {
  SOURCE_SETTING_REPOSITORY,
  type SourceSettingRepository,
} from './application/ports/source-setting-repository.port.js';
import { SourceReader } from './application/source-reader.js';
import { CollectSourceUseCase } from './application/use-cases/collect-source.use-case.js';
import { CollectSourcesUseCase } from './application/use-cases/collect-sources.use-case.js';
import { FindFirstOkRunsUseCase } from './application/use-cases/find-first-ok-runs.use-case.js';
import { FindSourceStatesUseCase } from './application/use-cases/find-source-states.use-case.js';
import { ListSourcesUseCase } from './application/use-cases/list-sources.use-case.js';
import { ReadSourceNowUseCase } from './application/use-cases/read-source-now.use-case.js';
import { SwitchSourceUseCase } from './application/use-cases/switch-source.use-case.js';
import { createJobSources } from './infrastructure/job-sources.js';
import { DiscardedTitleOrmEntity } from './infrastructure/persistence/discarded-title.orm-entity.js';
import { SourceRunOrmEntity } from './infrastructure/persistence/source-run.orm-entity.js';
import { SourceSettingOrmEntity } from './infrastructure/persistence/source-setting.orm-entity.js';
import { TypeOrmDiscardedTitleRepository } from './infrastructure/persistence/typeorm-discarded-title.repository.js';
import { TypeOrmSourceRunRepository } from './infrastructure/persistence/typeorm-source-run.repository.js';
import { TypeOrmSourceSettingRepository } from './infrastructure/persistence/typeorm-source-setting.repository.js';
import { TrabajitoSource } from './infrastructure/trabajito/trabajito-source.js';
import { CollectionLogger } from './infrastructure/collection-logger.js';
import { ScheduledCollection } from './presentation/scheduled-collection.js';
import { SourcesController } from './presentation/sources.controller.js';

const COLLECTION_REPORTER = Symbol('COLLECTION_REPORTER');

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SourceRunOrmEntity,
      SourceSettingOrmEntity,
      DiscardedTitleOrmEntity,
    ]),
    OpeningsModule,
  ],
  controllers: [SourcesController],
  providers: [
    { provide: SOURCE_RUN_REPOSITORY, useClass: TypeOrmSourceRunRepository },
    {
      provide: SOURCE_SETTING_REPOSITORY,
      useClass: TypeOrmSourceSettingRepository,
    },
    {
      provide: COLLECTION_REPORTER,
      useFactory: () => new CollectionLogger(new Logger('CollectSources')),
    },
    {
      provide: DISCARDED_TITLE_REPOSITORY,
      useClass: TypeOrmDiscardedTitleRepository,
    },
    {
      provide: CollectSourceUseCase,
      inject: [
        RegisterOpeningsUseCase,
        CountOpenOpeningsUseCase,
        SOURCE_RUN_REPOSITORY,
        SOURCE_SETTING_REPOSITORY,
      ],
      useFactory: (
        registerOpenings: RegisterOpeningsUseCase,
        countOpenOpenings: CountOpenOpeningsUseCase,
        runs: SourceRunRepository,
        settings: SourceSettingRepository,
      ) =>
        new CollectSourceUseCase(
          registerOpenings,
          countOpenOpenings,
          runs,
          settings,
          () => new Date(),
        ),
    },
    {
      provide: FindFirstOkRunsUseCase,
      inject: [SOURCE_RUN_REPOSITORY],
      useFactory: (runs: SourceRunRepository) =>
        new FindFirstOkRunsUseCase(runs),
    },
    {
      provide: JOB_SOURCES,
      inject: [FindStoredOpeningsUseCase, DISCARDED_TITLE_REPOSITORY],
      useFactory: (
        storedOpenings: FindStoredOpeningsUseCase,
        discardedTitles: DiscardedTitleRepository,
      ) =>
        createJobSources({
          storedOpenings,
          discardedTitles,
          logger: new Logger(TrabajitoSource.name),
          now: () => new Date(),
        }),
    },
    {
      provide: FindSourceStatesUseCase,
      inject: [JOB_SOURCES, SOURCE_RUN_REPOSITORY, SOURCE_SETTING_REPOSITORY],
      useFactory: (
        sources: JobSource[],
        runs: SourceRunRepository,
        settings: SourceSettingRepository,
      ) => new FindSourceStatesUseCase(sources, runs, settings),
    },
    {
      provide: SourceReader,
      inject: [CollectSourceUseCase, COLLECTION_REPORTER],
      useFactory: (
        collectSource: CollectSourceUseCase,
        reporter: CollectionReporter,
      ) => new SourceReader(collectSource, reporter, () => new Date()),
    },
    {
      provide: CollectSourcesUseCase,
      inject: [
        JOB_SOURCES,
        SourceReader,
        SOURCE_RUN_REPOSITORY,
        SOURCE_SETTING_REPOSITORY,
        COLLECTION_REPORTER,
      ],
      useFactory: (
        sources: JobSource[],
        reader: SourceReader,
        runs: SourceRunRepository,
        settings: SourceSettingRepository,
        reporter: CollectionReporter,
      ) =>
        new CollectSourcesUseCase(
          sources,
          reader,
          runs,
          settings,
          reporter,
          () => new Date(),
        ),
    },
    {
      provide: ListSourcesUseCase,
      inject: [
        JOB_SOURCES,
        SourceReader,
        SOURCE_RUN_REPOSITORY,
        SOURCE_SETTING_REPOSITORY,
        ConfigService,
      ],
      useFactory: (
        sources: JobSource[],
        reader: SourceReader,
        runs: SourceRunRepository,
        settings: SourceSettingRepository,
        config: ConfigService<Env, true>,
      ) =>
        new ListSourcesUseCase(
          sources,
          reader,
          runs,
          settings,
          config.get('COLLECTION_ENABLED', { infer: true }),
          () => new Date(),
        ),
    },
    {
      provide: ReadSourceNowUseCase,
      inject: [
        JOB_SOURCES,
        SourceReader,
        SOURCE_RUN_REPOSITORY,
        SOURCE_SETTING_REPOSITORY,
        ConfigService,
      ],
      useFactory: (
        sources: JobSource[],
        reader: SourceReader,
        runs: SourceRunRepository,
        settings: SourceSettingRepository,
        config: ConfigService<Env, true>,
      ) =>
        new ReadSourceNowUseCase(
          sources,
          reader,
          runs,
          settings,
          config.get('COLLECTION_ENABLED', { infer: true }),
          () => new Date(),
        ),
    },
    {
      provide: SwitchSourceUseCase,
      inject: [JOB_SOURCES, SOURCE_SETTING_REPOSITORY],
      useFactory: (sources: JobSource[], settings: SourceSettingRepository) =>
        new SwitchSourceUseCase(sources, settings, () => new Date()),
    },
    ScheduledCollection,
  ],
  exports: [
    CollectSourceUseCase,
    CollectSourcesUseCase,
    FindFirstOkRunsUseCase,
    FindSourceStatesUseCase,
  ],
})
export class CollectionModule {}
