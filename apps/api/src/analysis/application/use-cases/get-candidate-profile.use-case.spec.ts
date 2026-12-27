import { describe, expect, it } from 'vitest';
import {
  serializeProfile,
  type ProfileSources,
} from '../../domain/candidate-profile.js';
import { GetCandidateProfileUseCase } from './get-candidate-profile.use-case.js';

const sources: ProfileSources = {
  profile: {
    target: 'Backend',
    yearsOfExperience: 2,
    degree: 'Titulada',
    cities: ['Cochabamba'],
    modalities: ['Remoto'],
    strong: ['Java'],
    domain: [],
    alsoUsed: [],
    familiarOnly: [],
    notConfirmed: ['Go'],
    limits: [],
    languages: { spanish: 'Nativo', english: 'B1' },
  },
  cv: { experience: [], education: [], skills: [] },
  portfolio: { cases: [] },
};

const execute = (read: ProfileSources | null) =>
  new GetCandidateProfileUseCase({
    read: () => Promise.resolve(read),
  }).execute();

describe('GetCandidateProfileUseCase', () => {
  it('gives the built profile with its version', async () => {
    const current = await execute(sources);
    expect(current?.profile).toMatchObject({ strong: ['Java'], cases: [] });
    expect(current?.caseUrls).toEqual(new Map());
    // SHA-256 of an exact text, so the stored versions stay valid.
    expect(serializeProfile(current!.profile)).toBe(
      '{"alsoUsed":[],"cases":[],"cities":["Cochabamba"],"degree":"Titulada","domain":[],"education":[],"experience":[],"familiarOnly":[],"languages":{"english":"B1","spanish":"Nativo"},"limits":[],"modalities":["Remoto"],"notConfirmed":["Go"],"skills":[],"strong":["Java"],"target":"Backend","yearsOfExperience":2}',
    );
    expect(current?.version).toBe(
      '6f1ce2011a161db7d255355e39726e204acf44a23a42df80edf0284eb6ed4c6f',
    );
  });

  it('gives another version only when what is sent changes', async () => {
    const version = (await execute(sources))?.version;
    const { target, ...rest } = sources.profile;
    const reordered = { ...sources, profile: { ...rest, target } };
    expect((await execute(reordered))?.version).toBe(version);

    const changed = {
      ...sources,
      profile: { ...sources.profile, notConfirmed: ['Go', 'Rust'] },
    };
    expect((await execute(changed))?.version).not.toBe(version);
  });

  it('gives nothing without files', async () => {
    expect(await execute(null)).toBeNull();
  });

  it('does not hide an error of the files', async () => {
    const error = new Error('cv.local.json: is missing');
    const useCase = new GetCandidateProfileUseCase({
      read: () => Promise.reject(error),
    });
    await expect(useCase.execute()).rejects.toBe(error);
  });
});
