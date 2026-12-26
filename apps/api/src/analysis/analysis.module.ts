import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FindOpeningIdsUseCase } from '../openings/application/use-cases/find-opening-ids.use-case.js';
import { FindOpeningsByIdUseCase } from '../openings/application/use-cases/find-openings-by-id.use-case.js';
import { GetOpeningUseCase } from '../openings/application/use-cases/get-opening.use-case.js';
import { OpeningsModule } from '../openings/openings.module.js';
import type { Env } from '../shared/config/env.js';
import {
  ANALYSIS_REPOSITORY,
  type AnalysisRepository,
} from './application/ports/analysis-repository.port.js';
import {
  PROFILE_READER,
  type ProfileReader,
} from './application/ports/profile-reader.port.js';
import { GetAnalysisUseCase } from './application/use-cases/get-analysis.use-case.js';
import { GetCandidateProfileUseCase } from './application/use-cases/get-candidate-profile.use-case.js';
import { ListAnalysesUseCase } from './application/use-cases/list-analyses.use-case.js';
import { RescoreAnalysesUseCase } from './application/use-cases/rescore-analyses.use-case.js';
import { SaveAnalysisUseCase } from './application/use-cases/save-analysis.use-case.js';
import { JsonProfileReader } from './infrastructure/json-profile.reader.js';
import { AnalysisOrmEntity } from './infrastructure/persistence/analysis.orm-entity.js';
import { TypeOrmAnalysisRepository } from './infrastructure/persistence/typeorm-analysis.repository.js';
import { AnalysesController } from './presentation/analyses.controller.js';
import { ProfileCheck } from './presentation/profile-check.js';
import { ScoreUpdate } from './presentation/score-update.js';

@Module({
  imports: [TypeOrmModule.forFeature([AnalysisOrmEntity]), OpeningsModule],
  controllers: [AnalysesController],
  providers: [
    {
      provide: PROFILE_READER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): ProfileReader =>
        new JsonProfileReader(config.get('PROFILE_DIR', { infer: true })),
    },
    { provide: ANALYSIS_REPOSITORY, useClass: TypeOrmAnalysisRepository },
    {
      provide: GetCandidateProfileUseCase,
      inject: [PROFILE_READER],
      useFactory: (reader: ProfileReader) =>
        new GetCandidateProfileUseCase(reader),
    },
    {
      provide: SaveAnalysisUseCase,
      inject: [ANALYSIS_REPOSITORY],
      useFactory: (analyses: AnalysisRepository) =>
        new SaveAnalysisUseCase(analyses, () => new Date()),
    },
    {
      provide: RescoreAnalysesUseCase,
      inject: [ANALYSIS_REPOSITORY],
      useFactory: (analyses: AnalysisRepository) =>
        new RescoreAnalysesUseCase(analyses),
    },
    {
      provide: ListAnalysesUseCase,
      inject: [
        ANALYSIS_REPOSITORY,
        FindOpeningIdsUseCase,
        FindOpeningsByIdUseCase,
        GetCandidateProfileUseCase,
      ],
      useFactory: (
        analyses: AnalysisRepository,
        findOpeningIds: FindOpeningIdsUseCase,
        findOpenings: FindOpeningsByIdUseCase,
        getProfile: GetCandidateProfileUseCase,
      ) =>
        new ListAnalysesUseCase(
          analyses,
          findOpeningIds,
          findOpenings,
          getProfile,
        ),
    },
    {
      provide: GetAnalysisUseCase,
      inject: [
        ANALYSIS_REPOSITORY,
        GetOpeningUseCase,
        GetCandidateProfileUseCase,
      ],
      useFactory: (
        analyses: AnalysisRepository,
        getOpening: GetOpeningUseCase,
        getProfile: GetCandidateProfileUseCase,
      ) => new GetAnalysisUseCase(analyses, getOpening, getProfile),
    },
    ProfileCheck,
    ScoreUpdate,
  ],
})
export class AnalysisModule {}
