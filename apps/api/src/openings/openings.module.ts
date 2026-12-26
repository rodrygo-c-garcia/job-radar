import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  MARK_REPOSITORY,
  type MarkRepository,
} from './application/ports/mark-repository.port.js';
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
import { FindMarksUseCase } from './application/use-cases/find-marks.use-case.js';
import { FindOpeningsByIdUseCase } from './application/use-cases/find-openings-by-id.use-case.js';
import { FindSameJobUseCase } from './application/use-cases/find-same-job.use-case.js';
import { FindStoredOpeningsUseCase } from './application/use-cases/find-stored-openings.use-case.js';
import { GetOpeningUseCase } from './application/use-cases/get-opening.use-case.js';
import { ListOpeningsUseCase } from './application/use-cases/list-openings.use-case.js';
import { MarkOpeningUseCase } from './application/use-cases/mark-opening.use-case.js';
import { RegisterOpeningsUseCase } from './application/use-cases/register-openings.use-case.js';
import { SettleMarksUseCase } from './application/use-cases/settle-marks.use-case.js';
import { MarkOrmEntity } from './infrastructure/persistence/mark.orm-entity.js';
import { OpeningOrmEntity } from './infrastructure/persistence/opening.orm-entity.js';
import { TypeOrmMarkRepository } from './infrastructure/persistence/typeorm-mark.repository.js';
import { TypeOrmOpeningReader } from './infrastructure/persistence/typeorm-opening-reader.js';
import { TypeOrmOpeningRepository } from './infrastructure/persistence/typeorm-opening.repository.js';
import { OpeningsController } from './presentation/openings.controller.js';

@Module({
  imports: [TypeOrmModule.forFeature([OpeningOrmEntity, MarkOrmEntity])],
  controllers: [OpeningsController],
  providers: [
    { provide: OPENING_REPOSITORY, useClass: TypeOrmOpeningRepository },
    { provide: MARK_REPOSITORY, useClass: TypeOrmMarkRepository },
    TypeOrmOpeningReader,
    { provide: OPENING_READER, useExisting: TypeOrmOpeningReader },
    { provide: OPENING_LOOKUP, useExisting: TypeOrmOpeningReader },
    {
      provide: RegisterOpeningsUseCase,
      inject: [OPENING_REPOSITORY, SettleMarksUseCase],
      useFactory: (
        repository: OpeningRepository,
        settleMarks: SettleMarksUseCase,
      ) => new RegisterOpeningsUseCase(repository, settleMarks),
    },
    {
      provide: SettleMarksUseCase,
      inject: [FindJobsUseCase, MARK_REPOSITORY],
      useFactory: (findJobs: FindJobsUseCase, marks: MarkRepository) =>
        new SettleMarksUseCase(findJobs, marks),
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
      provide: FindOpeningsByIdUseCase,
      inject: [OPENING_LOOKUP],
      useFactory: (openings: OpeningLookup) =>
        new FindOpeningsByIdUseCase(openings),
    },
    {
      provide: FindMarksUseCase,
      inject: [MARK_REPOSITORY],
      useFactory: (marks: MarkRepository) => new FindMarksUseCase(marks),
    },
    {
      provide: MarkOpeningUseCase,
      inject: [GetOpeningUseCase, FindSameJobUseCase, MARK_REPOSITORY],
      useFactory: (
        getOpening: GetOpeningUseCase,
        findSameJob: FindSameJobUseCase,
        marks: MarkRepository,
      ) =>
        new MarkOpeningUseCase(
          getOpening,
          findSameJob,
          marks,
          () => new Date(),
        ),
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
    FindOpeningsByIdUseCase,
    FindMarksUseCase,
  ],
})
export class OpeningsModule {}
