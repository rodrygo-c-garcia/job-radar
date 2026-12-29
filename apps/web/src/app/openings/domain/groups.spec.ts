import { describe, expect, it } from 'vitest';
import { aJob, aMatch } from '../../../testing/openings';
import { groupJobs, limitsOf, noteOf } from './groups';
import type { Job } from './opening';

const now = new Date('2026-12-26T19:00:00.000Z');

const idsOf = (jobs: Job[]) =>
  groupJobs(jobs, now).map(({ name, jobs: rows }) => [
    name,
    rows.map(({ opening }) => opening.id),
  ]);

/** A low job with the brakes of these names. */
const braked = (...names: string[]) =>
  aJob(
    1,
    45,
    {},
    {
      match: aMatch({
        score: 45,
        brakes: names.map((name) => ({ name, limit: 45 })),
      }),
    },
  );

describe('groupJobs', () => {
  it('goes from the best level to the low ones', () => {
    expect(
      idsOf([aJob(2, 49), aJob(1, null), aJob(3, 50), aJob(4, 75)]),
    ).toEqual([
      ['apply', [4]],
      ['try', [3]],
      ['pending', [1]],
      ['low', [2]],
    ]);
  });

  it('leaves out the empty groups', () => {
    expect(idsOf([aJob(1, 20)])).toEqual([['low', [1]]]);
    expect(idsOf([])).toEqual([]);
  });

  it('uses the score, then the one before the brakes, then the closing', () => {
    const at = (id: number, before: number, closesAt: string | null) =>
      aJob(
        id,
        45,
        { closesAt },
        { match: aMatch({ score: 45, scoreBeforeBrakes: before }) },
      );
    expect(
      idsOf([
        at(1, 80, '2027-01-05T03:59:59.000Z'),
        at(2, 80, null),
        at(3, 80, '2026-12-29T03:59:59.000Z'),
        at(4, 95, null),
        aJob(5, 48),
      ]),
    ).toEqual([['low', [5, 4, 3, 1, 2]]]);
  });

  it('puts the closed ones after the open ones of the same score', () => {
    const past = '2026-12-20T03:59:59.000Z';
    expect(
      idsOf([
        aJob(1, 45, { status: 'closed', closesAt: past }),
        aJob(2, 45, { closesAt: '2027-01-05T03:59:59.000Z' }),
      ]),
    ).toEqual([['low', [2, 1]]]);
  });

  it('puts the newest first when nothing else tells them apart', () => {
    const newer = { postedAt: '2026-12-20T15:00:00.000Z' };
    expect(idsOf([aJob(1, 45), aJob(2, 45, newer)])).toEqual([['low', [2, 1]]]);
    expect(idsOf([aJob(1, null), aJob(2, null, newer)])).toEqual([
      ['pending', [2, 1]],
    ]);
  });

  it('uses the day it was found when the date is not known', () => {
    const undated = (id: number, day: string) =>
      aJob(id, 45, { postedAt: null, firstSeenAt: `${day}T15:00:00.000Z` });
    expect(
      idsOf([
        undated(1, '2026-12-10'),
        aJob(2, 45, { postedAt: '2026-12-15T15:00:00.000Z' }),
        undated(3, '2026-12-20'),
      ]),
    ).toEqual([['low', [3, 2, 1]]]);
  });

  it('does not change what it gets', () => {
    const jobs = [aJob(1, 45), aJob(2, 90)];
    groupJobs(jobs, now);
    expect(jobs.map(({ opening }) => opening.id)).toEqual([1, 2]);
  });
});

describe('limitsOf', () => {
  it('says every brake in words, the lowest one first', () => {
    expect(
      limitsOf(braked('internship-pay-unknown', 'above-his-experience')),
    ).toEqual([
      'Es una pasantía y no aclara si es paga',
      'Piden más experiencia de la que tenés',
    ]);
  });

  it('says them also when the job still fits', () => {
    const brakes = [{ name: 'above-his-experience', limit: 60 }];
    expect(
      limitsOf(aJob(1, 60, {}, { match: aMatch({ score: 60, brakes }) })),
    ).toEqual(['Piden más experiencia de la que tenés']);
  });

  it('says why it cannot be done from here', () => {
    const match = aMatch({
      score: 45,
      brakes: [{ name: 'not-from-here', limit: 45 }],
      workplace: { mode: 'hybrid', fromBolivia: 'yes', evidence: 'Híbrido' },
    });
    expect(
      limitsOf(
        aJob(1, 45, { location: 'LA PAZ', acceptedCities: [] }, { match }),
      ),
    ).toEqual(['Pide ir a la oficina en La Paz']);
  });

  it('has none without a brake that it knows, nor without a score', () => {
    expect(limitsOf(aJob(1, 30))).toEqual([]);
    expect(limitsOf(aJob(1, null))).toEqual([]);
    expect(limitsOf(braked('something-new'))).toEqual([]);
  });
});

describe('noteOf', () => {
  it('leaves the word to the brakes when there is one', () => {
    expect(noteOf(braked('main-technology-missing'), now)).toBe('');
  });

  it('has words for a low one without a brake that it knows', () => {
    const text = 'Pocas coincidencias con tu perfil';
    expect(noteOf(aJob(1, 30), now)).toBe(text);
    expect(noteOf(braked('something-new'), now)).toBe(text);
    expect(noteOf(braked('constructor'), now)).toBe(text);
  });

  it('says what happens with one without analysis', () => {
    expect(noteOf(aJob(1, null), now)).toBe('La IA la lee en unos minutos');
    expect(noteOf(aJob(1, null, { status: 'closed' }), now)).toBe(
      'Cerró antes de que la IA la leyera',
    );
  });

  it('says nothing of the ones that fit', () => {
    expect(noteOf(aJob(1, 90), now)).toBe('');
    expect(noteOf(aJob(1, 60), now)).toBe('');
  });
});
