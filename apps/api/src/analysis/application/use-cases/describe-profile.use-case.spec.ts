import { describe, expect, it } from 'vitest';
import type { CandidateProfile } from '../../domain/candidate-profile.js';
import { levelOf } from '../../domain/match-score.js';
import {
  DescribeProfileUseCase,
  type LoadedProfile,
} from './describe-profile.use-case.js';

const loaded: LoadedProfile = {
  version: 'abc123',
  loadedAt: new Date('2026-03-10T11:00:00Z'),
  profile: { target: 'Desarrolladora backend' } as CandidateProfile,
  caseUrls: new Map([['inventario', 'https://inventario.example.com/']]),
};

describe('DescribeProfileUseCase', () => {
  it('gives the loaded profile itself, with the addresses apart', () => {
    const analysis = { isOn: true, model: 'some-model' };
    const described = new DescribeProfileUseCase(
      loaded,
      analysis,
      'Ana',
    ).execute();
    expect(described).toEqual({
      version: 'abc123',
      loadedAt: loaded.loadedAt,
      profile: loaded.profile,
      caseUrls: { inventario: 'https://inventario.example.com/' },
      displayName: 'Ana',
      analysis,
      minimumAlertScore: 50,
    });
    expect(described.profile).toBe(loaded.profile);
  });

  it('has no name when it is not set', () => {
    const { displayName } = new DescribeProfileUseCase(
      loaded,
      { isOn: true, model: 'some-model' },
      '',
    ).execute();
    expect(displayName).toBeNull();
  });

  it('gives the rest without a profile', () => {
    const analysis = { isOn: false, model: 'some-model' };
    expect(new DescribeProfileUseCase(null, analysis, 'Ana').execute()).toEqual(
      {
        version: null,
        loadedAt: null,
        profile: null,
        caseUrls: {},
        displayName: 'Ana',
        analysis,
        minimumAlertScore: 50,
      },
    );
  });

  it('gives as minimum the first score that is not low', () => {
    const { minimumAlertScore } = new DescribeProfileUseCase(
      null,
      { isOn: false, model: '' },
      '',
    ).execute();
    expect(levelOf(minimumAlertScore)).not.toBe('low');
    expect(levelOf(minimumAlertScore - 1)).toBe('low');
  });
});
