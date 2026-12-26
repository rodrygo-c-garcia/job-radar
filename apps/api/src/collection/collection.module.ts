import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CountOpenOpenings } from '../openings/application/count-open-openings.js';
import { RegisterOpenings } from '../openings/application/register-openings.js';
import { OpeningsModule } from '../openings/openings.module.js';
import { CollectSource } from './application/collect-source.js';
import type { SourceRunRepository } from './application/source-run-repository.js';
import { SourceRunEntity } from './infrastructure/source-run.entity.js';
import { TypeOrmSourceRunRepository } from './infrastructure/typeorm-source-run-repository.js';

@Module({
  imports: [TypeOrmModule.forFeature([SourceRunEntity]), OpeningsModule],
  providers: [
    TypeOrmSourceRunRepository,
    {
      provide: CollectSource,
      inject: [RegisterOpenings, CountOpenOpenings, TypeOrmSourceRunRepository],
      useFactory: (
        registerOpenings: RegisterOpenings,
        countOpenOpenings: CountOpenOpenings,
        runs: SourceRunRepository,
      ) =>
        new CollectSource(
          registerOpenings,
          countOpenOpenings,
          runs,
          () => new Date(),
        ),
    },
  ],
  exports: [CollectSource],
})
export class CollectionModule {}
