import { Logger, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CountOpenOpeningsUseCase } from '../openings/application/use-cases/count-open-openings.use-case.js';
import { FindStoredOpeningsUseCase } from '../openings/application/use-cases/find-stored-openings.use-case.js';
import { RegisterOpeningsUseCase } from '../openings/application/use-cases/register-openings.use-case.js';
import { OpeningsModule } from '../openings/openings.module.js';
import { CollectSource } from './application/collect-source.js';
import { CollectSources } from './application/collect-sources.js';
import { FindFirstOkRuns } from './application/find-first-ok-runs.js';
import { FindSourceStates } from './application/find-source-states.js';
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
import { DiscardedTitleEntity } from './infrastructure/discarded-title.entity.js';
import { createJobSources } from './infrastructure/job-sources.js';
import { SourceRunEntity } from './infrastructure/source-run.entity.js';
import { TrabajitoSource } from './infrastructure/trabajito/trabajito-source.js';
import { TypeOrmDiscardedTitleRepository } from './infrastructure/typeorm-discarded-title-repository.js';
import { TypeOrmSourceRunRepository } from './infrastructure/typeorm-source-run-repository.js';
import { CollectionLogger } from './presentation/collection-logger.js';
import { ScheduledCollection } from './presentation/scheduled-collection.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([SourceRunEntity, DiscardedTitleEntity]),
    OpeningsModule,
  ],
  providers: [
    { provide: SOURCE_RUN_REPOSITORY, useClass: TypeOrmSourceRunRepository },
    {
      provide: DISCARDED_TITLE_REPOSITORY,
      useClass: TypeOrmDiscardedTitleRepository,
    },
    {
      provide: CollectSource,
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
        new CollectSource(
          registerOpenings,
          countOpenOpenings,
          runs,
          () => new Date(),
        ),
    },
    {
      provide: FindFirstOkRuns,
      inject: [SOURCE_RUN_REPOSITORY],
      useFactory: (runs: SourceRunRepository) => new FindFirstOkRuns(runs),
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
      provide: FindSourceStates,
      inject: [JOB_SOURCES, SOURCE_RUN_REPOSITORY],
      useFactory: (sources: JobSource[], runs: SourceRunRepository) =>
        new FindSourceStates(sources, runs),
    },
    {
      provide: CollectSources,
      inject: [JOB_SOURCES, CollectSource, SOURCE_RUN_REPOSITORY],
      useFactory: (
        sources: JobSource[],
        collectSource: CollectSource,
        runs: SourceRunRepository,
      ) =>
        new CollectSources(
          sources,
          collectSource,
          runs,
          new CollectionLogger(new Logger(CollectSources.name)),
          () => new Date(),
        ),
    },
    ScheduledCollection,
  ],
  exports: [CollectSource, CollectSources, FindFirstOkRuns, FindSourceStates],
})
export class CollectionModule {}
