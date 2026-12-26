import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  OPENING_LOOKUP,
  type OpeningLookup,
} from './application/ports/opening-lookup.port.js';
import {
  OPENING_READER,
  type OpeningReader,
} from './application/ports/opening-reader.port.js';
import {
  OPENING_REPOSITORY,
  type OpeningRepository,
} from './application/ports/opening-repository.port.js';
import { CountOpenOpeningsUseCase } from './application/use-cases/count-open-openings.use-case.js';
import { FindJobsUseCase } from './application/use-cases/find-jobs.use-case.js';
import { FindOpeningIdsUseCase } from './application/use-cases/find-opening-ids.use-case.js';
import { FindOpeningsByIdUseCase } from './application/use-cases/find-openings-by-id.use-case.js';
import { FindSameJobUseCase } from './application/use-cases/find-same-job.use-case.js';
import { FindStoredOpeningsUseCase } from './application/use-cases/find-stored-openings.use-case.js';
import { GetOpeningUseCase } from './application/use-cases/get-opening.use-case.js';
import { ListOpeningsUseCase } from './application/use-cases/list-openings.use-case.js';
import { RegisterOpeningsUseCase } from './application/use-cases/register-openings.use-case.js';
import { OpeningOrmEntity } from './infrastructure/persistence/opening.orm-entity.js';
import { TypeOrmOpeningReader } from './infrastructure/persistence/typeorm-opening-reader.js';
import { TypeOrmOpeningRepository } from './infrastructure/persistence/typeorm-opening.repository.js';
import { OpeningsController } from './presentation/openings.controller.js';

@Module({
  imports: [TypeOrmModule.forFeature([OpeningOrmEntity])],
  controllers: [OpeningsController],
  providers: [
    { provide: OPENING_REPOSITORY, useClass: TypeOrmOpeningRepository },
    TypeOrmOpeningReader,
    { provide: OPENING_READER, useExisting: TypeOrmOpeningReader },
    { provide: OPENING_LOOKUP, useExisting: TypeOrmOpeningReader },
    {
      provide: RegisterOpeningsUseCase,
      inject: [OPENING_REPOSITORY],
      useFactory: (repository: OpeningRepository) =>
        new RegisterOpeningsUseCase(repository),
    },
    {
      provide: CountOpenOpeningsUseCase,
      inject: [OPENING_REPOSITORY],
      useFactory: (repository: OpeningRepository) =>
        new CountOpenOpeningsUseCase(repository),
    },
    {
      provide: FindStoredOpeningsUseCase,
      inject: [OPENING_REPOSITORY],
      useFactory: (repository: OpeningRepository) =>
        new FindStoredOpeningsUseCase(repository),
    },
    {
      provide: ListOpeningsUseCase,
      inject: [OPENING_READER],
      useFactory: (reader: OpeningReader) => new ListOpeningsUseCase(reader),
    },
    {
      provide: GetOpeningUseCase,
      inject: [OPENING_READER],
      useFactory: (reader: OpeningReader) => new GetOpeningUseCase(reader),
    },
    {
      provide: FindJobsUseCase,
      inject: [OPENING_READER],
      useFactory: (reader: OpeningReader) => new FindJobsUseCase(reader),
    },
    {
      provide: FindSameJobUseCase,
      inject: [FindJobsUseCase],
      useFactory: (findJobs: FindJobsUseCase) =>
        new FindSameJobUseCase(findJobs),
    },
    {
      provide: FindOpeningIdsUseCase,
      inject: [OPENING_LOOKUP],
      useFactory: (openings: OpeningLookup) =>
        new FindOpeningIdsUseCase(openings),
    },
    {
      provide: FindOpeningsByIdUseCase,
      inject: [OPENING_LOOKUP],
      useFactory: (openings: OpeningLookup) =>
        new FindOpeningsByIdUseCase(openings),
    },
  ],
  exports: [
    RegisterOpeningsUseCase,
    CountOpenOpeningsUseCase,
    FindStoredOpeningsUseCase,
    ListOpeningsUseCase,
    GetOpeningUseCase,
    FindJobsUseCase,
    FindSameJobUseCase,
    FindOpeningIdsUseCase,
    FindOpeningsByIdUseCase,
  ],
})
export class OpeningsModule {}
