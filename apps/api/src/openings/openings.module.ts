import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CountOpenOpenings } from './application/count-open-openings.js';
import { FindStoredOpenings } from './application/find-stored-openings.js';
import { GetOpening } from './application/get-opening.js';
import { ListOpenings } from './application/list-openings.js';
import {
  OPENING_READER,
  type OpeningReader,
} from './application/ports/opening-reader.port.js';
import {
  OPENING_REPOSITORY,
  type OpeningRepository,
} from './application/ports/opening-repository.port.js';
import { RegisterOpenings } from './application/register-openings.js';
import { OpeningEntity } from './infrastructure/opening.entity.js';
import { TypeOrmOpeningReader } from './infrastructure/typeorm-opening-reader.js';
import { TypeOrmOpeningRepository } from './infrastructure/typeorm-opening-repository.js';
import { OpeningsController } from './presentation/openings.controller.js';

@Module({
  imports: [TypeOrmModule.forFeature([OpeningEntity])],
  controllers: [OpeningsController],
  providers: [
    { provide: OPENING_REPOSITORY, useClass: TypeOrmOpeningRepository },
    { provide: OPENING_READER, useClass: TypeOrmOpeningReader },
    {
      provide: RegisterOpenings,
      inject: [OPENING_REPOSITORY],
      useFactory: (repository: OpeningRepository) =>
        new RegisterOpenings(repository),
    },
    {
      provide: CountOpenOpenings,
      inject: [OPENING_REPOSITORY],
      useFactory: (repository: OpeningRepository) =>
        new CountOpenOpenings(repository),
    },
    {
      provide: FindStoredOpenings,
      inject: [OPENING_REPOSITORY],
      useFactory: (repository: OpeningRepository) =>
        new FindStoredOpenings(repository),
    },
    {
      provide: ListOpenings,
      inject: [OPENING_READER],
      useFactory: (reader: OpeningReader) => new ListOpenings(reader),
    },
    {
      provide: GetOpening,
      inject: [OPENING_READER],
      useFactory: (reader: OpeningReader) => new GetOpening(reader),
    },
  ],
  exports: [
    RegisterOpenings,
    CountOpenOpenings,
    FindStoredOpenings,
    ListOpenings,
  ],
})
export class OpeningsModule {}
