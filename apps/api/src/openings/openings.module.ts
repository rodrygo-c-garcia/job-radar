import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CountOpenOpenings } from './application/count-open-openings.js';
import { FindStoredOpenings } from './application/find-stored-openings.js';
import { GetOpening } from './application/get-opening.js';
import { ListOpenings } from './application/list-openings.js';
import type { OpeningReader } from './application/opening-reader.js';
import type { OpeningRepository } from './application/opening-repository.js';
import { RegisterOpenings } from './application/register-openings.js';
import { OpeningEntity } from './infrastructure/opening.entity.js';
import { TypeOrmOpeningReader } from './infrastructure/typeorm-opening-reader.js';
import { TypeOrmOpeningRepository } from './infrastructure/typeorm-opening-repository.js';
import { OpeningsController } from './presentation/openings.controller.js';

@Module({
  imports: [TypeOrmModule.forFeature([OpeningEntity])],
  controllers: [OpeningsController],
  providers: [
    TypeOrmOpeningRepository,
    TypeOrmOpeningReader,
    {
      provide: RegisterOpenings,
      inject: [TypeOrmOpeningRepository],
      useFactory: (repository: OpeningRepository) =>
        new RegisterOpenings(repository),
    },
    {
      provide: CountOpenOpenings,
      inject: [TypeOrmOpeningRepository],
      useFactory: (repository: OpeningRepository) =>
        new CountOpenOpenings(repository),
    },
    {
      provide: FindStoredOpenings,
      inject: [TypeOrmOpeningRepository],
      useFactory: (repository: OpeningRepository) =>
        new FindStoredOpenings(repository),
    },
    {
      provide: ListOpenings,
      inject: [TypeOrmOpeningReader],
      useFactory: (reader: OpeningReader) => new ListOpenings(reader),
    },
    {
      provide: GetOpening,
      inject: [TypeOrmOpeningReader],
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
