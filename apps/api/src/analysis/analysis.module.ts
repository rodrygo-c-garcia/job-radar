import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CollectSourcesUseCase } from '../collection/application/use-cases/collect-sources.use-case.js';
import { CollectionModule } from '../collection/collection.module.js';
import { FindJobsUseCase } from '../openings/application/use-cases/find-jobs.use-case.js';
import { FindMarksUseCase } from '../openings/application/use-cases/find-marks.use-case.js';
import { FindOpeningsByIdUseCase } from '../openings/application/use-cases/find-openings-by-id.use-case.js';
import { FindSameJobUseCase } from '../openings/application/use-cases/find-same-job.use-case.js';
import { GetOpeningUseCase } from '../openings/application/use-cases/get-opening.use-case.js';
import { ListOpeningsUseCase } from '../openings/application/use-cases/list-openings.use-case.js';
import { OpeningsModule } from '../openings/openings.module.js';
import type { Env } from '../shared/config/env.js';
import { findUsableProfile } from './application/analysis-freshness.js';
import {
  ANALYSIS_REPOSITORY,
  type AnalysisRepository,
} from './application/ports/analysis-repository.port.js';
import {
  ATTEMPT_HISTORY,
  type AttemptHistory,
} from './application/ports/attempt-history.port.js';
import {
  JOB_READER,
  type JobReader,
} from './application/ports/job-reader.port.js';
import {
  PROFILE_READER,
  type ProfileReader,
} from './application/ports/profile-reader.port.js';
import { AnalyzeOpeningsUseCase } from './application/use-cases/analyze-openings.use-case.js';
import { FindMatchesUseCase } from './application/use-cases/find-matches.use-case.js';
import { GetAnalysisUseCase } from './application/use-cases/get-analysis.use-case.js';
import {
  DescribeProfileUseCase,
  type LoadedProfile,
} from './application/use-cases/describe-profile.use-case.js';
import {
  type CurrentProfile,
  GetCandidateProfileUseCase,
} from './application/use-cases/get-candidate-profile.use-case.js';
import { ListAnalysesUseCase } from './application/use-cases/list-analyses.use-case.js';
import { RescoreAnalysesUseCase } from './application/use-cases/rescore-analyses.use-case.js';
import { SaveAnalysisUseCase } from './application/use-cases/save-analysis.use-case.js';
import { AnalysisLogger } from './infrastructure/analysis-logger.js';
import { GeminiJobReader } from './infrastructure/gemini/gemini-job-reader.js';
import { JsonProfileReader } from './infrastructure/json-profile.reader.js';
import { AnalysisOrmEntity } from './infrastructure/persistence/analysis.orm-entity.js';
import { AttemptOrmEntity } from './infrastructure/persistence/attempt.orm-entity.js';
import { TypeOrmAnalysisRepository } from './infrastructure/persistence/typeorm-analysis.repository.js';
import { TypeOrmAttemptHistory } from './infrastructure/persistence/typeorm-attempt-history.js';
import { AnalysesController } from './presentation/analyses.controller.js';
import { ProfileController } from './presentation/profile.controller.js';
import { ProfileCheck } from './presentation/profile-check.js';
import { ScheduledAnalysis } from './presentation/scheduled-analysis.js';
import { ScoreUpdate } from './presentation/score-update.js';

/** Token of what makes the requests to Gemini. The tests replace it. */
export const GEMINI_FETCH = Symbol('GEMINI_FETCH');

/**
 * Token of the profile as it was at start, or null without a usable one. It is
 * read only once, so what is shown and what is sent to the AI are the same, and
 * one that is being edited is not paid for each time it is saved.
 */
const LOADED_PROFILE = Symbol('LOADED_PROFILE');

/** Token of the loaded profile, or null when the analysis is off. */
const ANALYSIS_PROFILE = Symbol('ANALYSIS_PROFILE');

@Module({
  imports: [
    TypeOrmModule.forFeature([AnalysisOrmEntity, AttemptOrmEntity]),
    OpeningsModule,
    CollectionModule,
  ],
  controllers: [AnalysesController, ProfileController],
  providers: [
    {
      provide: PROFILE_READER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): ProfileReader =>
        new JsonProfileReader(config.get('PROFILE_DIR', { infer: true })),
    },
    { provide: ANALYSIS_REPOSITORY, useClass: TypeOrmAnalysisRepository },
    { provide: ATTEMPT_HISTORY, useClass: TypeOrmAttemptHistory },
    {
      provide: GetCandidateProfileUseCase,
      inject: [PROFILE_READER],
      useFactory: (reader: ProfileReader) =>
        new GetCandidateProfileUseCase(reader),
    },
    {
      provide: LOADED_PROFILE,
      inject: [GetCandidateProfileUseCase],
      useFactory: async (
        getProfile: GetCandidateProfileUseCase,
      ): Promise<LoadedProfile | null> => {
        const profile = await findUsableProfile(getProfile);
        return profile && { ...profile, loadedAt: new Date() };
      },
    },
    { provide: GEMINI_FETCH, useFactory: () => fetch },
    {
      provide: JOB_READER,
      inject: [ConfigService, LOADED_PROFILE, GEMINI_FETCH],
      // Null without a key or a profile. A new profile needs a restart.
      useFactory: (
        config: ConfigService<Env, true>,
        profile: LoadedProfile | null,
        geminiFetch: typeof fetch,
      ): JobReader | null => {
        const apiKey = config.get('GEMINI_API_KEY', { infer: true });
        const model = config.get('GEMINI_MODEL', { infer: true });
        if (!apiKey || !profile) return null;
        return new GeminiJobReader({ apiKey, model }, { fetch: geminiFetch });
      },
    },
    {
      provide: ANALYSIS_PROFILE,
      inject: [JOB_READER, LOADED_PROFILE],
      useFactory: (
        reader: JobReader | null,
        profile: LoadedProfile | null,
      ): CurrentProfile | null => reader && profile,
    },
    {
      provide: DescribeProfileUseCase,
      inject: [LOADED_PROFILE, ANALYSIS_PROFILE, ConfigService],
      useFactory: (
        loaded: LoadedProfile | null,
        analyzed: CurrentProfile | null,
        config: ConfigService<Env, true>,
      ) =>
        new DescribeProfileUseCase(
          loaded,
          {
            isOn: analyzed !== null,
            model: config.get('GEMINI_MODEL', { infer: true }),
          },
          config.get('DISPLAY_NAME', { infer: true }),
        ),
    },
    {
      provide: SaveAnalysisUseCase,
      inject: [ANALYSIS_REPOSITORY],
      useFactory: (analyses: AnalysisRepository) =>
        new SaveAnalysisUseCase(analyses, () => new Date()),
    },
    {
      provide: AnalyzeOpeningsUseCase,
      inject: [
        JOB_READER,
        ANALYSIS_PROFILE,
        ListOpeningsUseCase,
        FindOpeningsByIdUseCase,
        CollectSourcesUseCase,
        ANALYSIS_REPOSITORY,
        SaveAnalysisUseCase,
        ATTEMPT_HISTORY,
      ],
      // Null when the analysis is off.
      useFactory: (
        reader: JobReader | null,
        profile: CurrentProfile | null,
        listOpenings: ListOpeningsUseCase,
        findOpenings: FindOpeningsByIdUseCase,
        collection: CollectSourcesUseCase,
        analyses: AnalysisRepository,
        saveAnalysis: SaveAnalysisUseCase,
        attempts: AttemptHistory,
      ): AnalyzeOpeningsUseCase | null => {
        if (!reader || !profile) return null;
        return new AnalyzeOpeningsUseCase({
          listOpenings,
          findOpenings,
          collection,
          reader,
          profile,
          analyses,
          saveAnalysis,
          attempts,
          reporter: new AnalysisLogger(new Logger('AnalyzeOpenings')),
          now: () => new Date(),
        });
      },
    },
    {
      provide: FindMatchesUseCase,
      inject: [
        ANALYSIS_REPOSITORY,
        FindOpeningsByIdUseCase,
        ATTEMPT_HISTORY,
        JOB_READER,
        ANALYSIS_PROFILE,
      ],
      useFactory: (
        analyses: AnalysisRepository,
        findOpenings: FindOpeningsByIdUseCase,
        attempts: AttemptHistory,
        reader: JobReader | null,
        profile: CurrentProfile | null,
      ) =>
        new FindMatchesUseCase(
          analyses,
          findOpenings,
          attempts,
          reader &&
            profile && { version: profile.version, model: reader.model },
          () => new Date(),
        ),
    },
    {
      provide: RescoreAnalysesUseCase,
      inject: [ANALYSIS_REPOSITORY, FindOpeningsByIdUseCase],
      useFactory: (
        analyses: AnalysisRepository,
        findOpenings: FindOpeningsByIdUseCase,
      ) => new RescoreAnalysesUseCase(analyses, findOpenings),
    },
    {
      provide: ListAnalysesUseCase,
      inject: [
        ANALYSIS_REPOSITORY,
        FindJobsUseCase,
        FindMarksUseCase,
        FindOpeningsByIdUseCase,
        GetCandidateProfileUseCase,
      ],
      useFactory: (
        analyses: AnalysisRepository,
        findJobs: FindJobsUseCase,
        findMarks: FindMarksUseCase,
        findOpenings: FindOpeningsByIdUseCase,
        getProfile: GetCandidateProfileUseCase,
      ) =>
        new ListAnalysesUseCase(
          analyses,
          findJobs,
          findMarks,
          findOpenings,
          getProfile,
        ),
    },
    {
      provide: GetAnalysisUseCase,
      inject: [
        ANALYSIS_REPOSITORY,
        GetOpeningUseCase,
        FindSameJobUseCase,
        FindMarksUseCase,
        FindOpeningsByIdUseCase,
        GetCandidateProfileUseCase,
      ],
      useFactory: (
        analyses: AnalysisRepository,
        getOpening: GetOpeningUseCase,
        findSameJob: FindSameJobUseCase,
        findMarks: FindMarksUseCase,
        findOpenings: FindOpeningsByIdUseCase,
        getProfile: GetCandidateProfileUseCase,
      ) =>
        new GetAnalysisUseCase(
          analyses,
          getOpening,
          findSameJob,
          findMarks,
          findOpenings,
          getProfile,
        ),
    },
    ProfileCheck,
    ScoreUpdate,
    ScheduledAnalysis,
  ],
  exports: [FindMatchesUseCase],
})
export class AnalysisModule {}
