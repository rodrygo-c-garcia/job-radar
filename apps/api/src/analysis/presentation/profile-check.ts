import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import {
  JOB_READER,
  type JobReader,
} from '../application/ports/job-reader.port.js';
import { GetCandidateProfileUseCase } from '../application/use-cases/get-candidate-profile.use-case.js';

/**
 * Reads the profile at start, so a wrong file is known then and not later, and
 * says whether the analysis is on.
 */
@Injectable()
export class ProfileCheck implements OnModuleInit {
  private readonly logger = new Logger(ProfileCheck.name);

  constructor(
    @Inject(GetCandidateProfileUseCase)
    private readonly getProfile: Pick<GetCandidateProfileUseCase, 'execute'>,
    /** Null without a key or a profile. */
    @Inject(JOB_READER)
    private readonly reader: Pick<JobReader, 'model'> | null,
  ) {}

  /**
   * A wrong file turns off only the analysis: the alerts must go on, and its
   * message names the file and the field without their values.
   */
  async onModuleInit(): Promise<void> {
    try {
      const current = await this.getProfile.execute();
      if (!current) {
        this.logger.warn('The analysis is off: there is no candidate profile');
        return;
      }
      this.logger.log(
        `The candidate profile is ready, version ${current.version}`,
      );
      if (this.reader) {
        this.logger.log(
          `The analysis is on, with the model ${this.reader.model}`,
        );
      } else {
        this.logger.warn('The analysis is off: GEMINI_API_KEY is not set');
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(`The analysis is off: ${reason}`);
    }
  }
}
