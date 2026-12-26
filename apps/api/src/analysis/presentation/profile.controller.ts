import { Controller, Get } from '@nestjs/common';
import { DescribeProfileUseCase } from '../application/use-cases/describe-profile.use-case.js';
import { type ProfileResponse, toProfile } from './profile-response.js';

/** Read only: the profile changes in its files, with a restart. */
@Controller('profile')
export class ProfileController {
  constructor(private readonly describeProfile: DescribeProfileUseCase) {}

  @Get()
  get(): ProfileResponse {
    return toProfile(this.describeProfile.execute());
  }
}
