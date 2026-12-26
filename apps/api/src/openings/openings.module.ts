import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CountOpenOpenings } from './application/count-open-openings.js';
import type { OpeningRepository } from './application/opening-repository.js';
import { RegisterOpenings } from './application/register-openings.js';
import { OpeningEntity } from './infrastructure/opening.entity.js';
import { TypeOrmOpeningRepository } from './infrastructure/typeorm-opening-repository.js';

@Module({
  imports: [TypeOrmModule.forFeature([OpeningEntity])],
  providers: [
    TypeOrmOpeningRepository,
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
  ],
  exports: [RegisterOpenings, CountOpenOpenings],
})
export class OpeningsModule {}
