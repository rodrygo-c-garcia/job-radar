import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentProfile } from '../application/use-cases/get-candidate-profile.use-case.js';
import { ProfileCheck } from './profile-check.js';

describe('ProfileCheck', () => {
  const log = vi.fn();
  const warn = vi.fn();

  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(log);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(warn);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  const current = {
    version: 'abc123',
    profile: { target: 'hunter2' },
  } as CurrentProfile;

  it('says the version of the profile and the model, and no content', async () => {
    await new ProfileCheck(
      { execute: () => Promise.resolve(current) },
      { model: 'some-model' },
    ).onModuleInit();
    expect(log.mock.calls).toEqual([
      ['The candidate profile is ready, version abc123'],
      ['The analysis is on, with the model some-model'],
    ]);
    expect(warn).not.toHaveBeenCalled();
  });

  it('says that the analysis is off without a key', async () => {
    await new ProfileCheck(
      { execute: () => Promise.resolve(current) },
      null,
    ).onModuleInit();
    expect(log.mock.calls).toEqual([
      ['The candidate profile is ready, version abc123'],
    ]);
    expect(warn.mock.calls).toEqual([
      ['The analysis is off: GEMINI_API_KEY is not set'],
    ]);
  });

  it('says that the analysis is off without a profile', async () => {
    await new ProfileCheck(
      { execute: () => Promise.resolve(null) },
      null,
    ).onModuleInit();
    expect(warn.mock.calls).toEqual([
      ['The analysis is off: there is no candidate profile'],
    ]);
    expect(log).not.toHaveBeenCalled();
  });

  it('lets the app start when a file is wrong, and says which one', async () => {
    const error = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => {});
    const wrong = new Error('cv.local.json: wrong shape');
    await new ProfileCheck(
      { execute: () => Promise.reject(wrong) },
      null,
    ).onModuleInit();
    expect(error.mock.calls).toEqual([
      ['The analysis is off: cv.local.json: wrong shape'],
    ]);
  });
});
