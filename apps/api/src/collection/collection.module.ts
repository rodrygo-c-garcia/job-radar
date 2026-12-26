import { Logger, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CountOpenOpeningsUseCase } from '../openings/application/use-cases/count-open-openings.use-case.js';
import { FindStoredOpeningsUseCase } from '../openings/application/use-cases/find-stored-openings.use-case.js';
import { RegisterOpeningsUseCase } from '../openings/application/use-cases/register-openings.use-case.js';
import { OpeningsModule } from '../openings/openings.module.js';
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
import { CollectSourceUseCase } from './application/use-cases/collect-source.use-case.js';
import { CollectSourcesUseCase } from './application/use-cases/collect-sources.use-case.js';
import { FindFirstOkRunsUseCase } from './application/use-cases/find-first-ok-runs.use-case.js';
import { FindSourceStatesUseCase } from './application/use-cases/find-source-states.use-case.js';
import { createJobSources } from './infrastructure/job-sources.js';
import { DiscardedTitleOrmEntity } from './infrastructure/persistence/discarded-title.orm-entity.js';
import { SourceRunOrmEntity } from './infrastructure/persistence/source-run.orm-entity.js';
import { TypeOrmDiscardedTitleRepository } from './infrastructure/persistence/typeorm-discarded-title.repository.js';
import { TypeOrmSourceRunRepository } from './infrastructure/persistence/typeorm-source-run.repository.js';
import { TrabajitoSource } from './infrastructure/trabajito/trabajito-source.js';
import { CollectionLogger } from './infrastructure/collection-logger.js';
import { ScheduledCollection } from './presentation/scheduled-collection.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([SourceRunOrmEntity, DiscardedTitleOrmEntity]),
    OpeningsModule,
  ],
  providers: [
    { provide: SOURCE_RUN_REPOSITORY, useClass: TypeOrmSourceRunRepository },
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
      ],
      useFactory: (
        registerOpenings: RegisterOpeningsUseCase,
        countOpenOpenings: CountOpenOpeningsUseCase,
        runs: SourceRunRepository,
      ) =>
        new CollectSourceUseCase(
          registerOpenings,
          countOpenOpenings,
          runs,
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
      inject: [JOB_SOURCES, SOURCE_RUN_REPOSITORY],
      useFactory: (sources: JobSource[], runs: SourceRunRepository) =>
        new FindSourceStatesUseCase(sources, runs),
    },
    {
      provide: CollectSourcesUseCase,
      inject: [JOB_SOURCES, CollectSourceUseCase, SOURCE_RUN_REPOSITORY],
      useFactory: (
        sources: JobSource[],
        collectSource: CollectSourceUseCase,
        runs: SourceRunRepository,
      ) =>
        new CollectSourcesUseCase(
          sources,
          collectSource,
          runs,
          new CollectionLogger(new Logger('CollectSources')),
          () => new Date(),
        ),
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
