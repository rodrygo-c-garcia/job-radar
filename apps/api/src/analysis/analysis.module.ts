import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../shared/config/env.js';
import {
  PROFILE_READER,
  type ProfileReader,
} from './application/ports/profile-reader.port.js';
import { GetCandidateProfileUseCase } from './application/use-cases/get-candidate-profile.use-case.js';
import { JsonProfileReader } from './infrastructure/json-profile.reader.js';
import { ProfileCheck } from './presentation/profile-check.js';

@Module({
  providers: [
    {
      provide: PROFILE_READER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): ProfileReader =>
        new JsonProfileReader(config.get('PROFILE_DIR', { infer: true })),
    },
    {
      provide: GetCandidateProfileUseCase,
      inject: [PROFILE_READER],
      useFactory: (reader: ProfileReader) =>
        new GetCandidateProfileUseCase(reader),
    },
    ProfileCheck,
  ],
})
export class AnalysisModule {}
