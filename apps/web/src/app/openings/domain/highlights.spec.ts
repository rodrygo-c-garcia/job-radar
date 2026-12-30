import { describe, expect, it } from 'vitest';
import { abroad, aJob, aMatch, forLatam } from '../../../testing/openings';
import {
  countByPlace,
  greetingOf,
  pickClosingSoon,
  pickClosingToday,
  pickFeatured,
  seeAllText,
} from './highlights';
import type { Job } from './opening';

/** The 26th at 15:00 in Bolivia. */
const now = new Date('2026-12-26T19:00:00.000Z');

/** The end of a day that is some days from now, in Bolivia. */
function closesIn(days: number) {
  const closesAt = new Date(Date.UTC(2026, 11, 27 + days, 3, 59, 59));
  return { closesAt: closesAt.toISOString() };
}
const idOf = (job: Job | null) => job?.opening.id ?? null;
const featuredOf = (...jobs: Job[]) => idOf(pickFeatured(jobs, now));

describe('pickFeatured', () => {
  it('is the best score when none closes soon', () => {
    expect(featuredOf(aJob(1, 80), aJob(2, 95, closesIn(4)), aJob(3, 60))).toBe(
      2,
    );
  });

  it('is first the one that closes within 3 days', () => {
    expect(featuredOf(aJob(1, 95), aJob(2, 55, closesIn(3)))).toBe(2);
    expect(featuredOf(aJob(1, 95), aJob(2, 55, closesIn(4)))).toBe(1);
  });

  it('is the best score of the ones that close within 3 days', () => {
    expect(featuredOf(aJob(1, 60, closesIn(0)), aJob(2, 90, closesIn(3)))).toBe(
      2,
    );
  });

  it('uses the score before the brakes to break a tie', () => {
    const braked = (id: number, scoreBeforeBrakes: number) =>
      aJob(id, 60, {}, { match: aMatch({ score: 60, scoreBeforeBrakes }) });
    expect(featuredOf(braked(1, 70), braked(2, 85))).toBe(2);
  });

  it('is never low, without analysis, decided nor closed', () => {
    expect(
      featuredOf(
        aJob(1, 49, closesIn(1)),
        aJob(2, null, closesIn(1)),
        aJob(3, 90, {}, { status: 'applied' }),
        aJob(4, 90, {}, { status: 'discarded' }),
        aJob(5, 90, { status: 'closed' }),
      ),
    ).toBeNull();
    expect(featuredOf(aJob(1, 50, {}, { status: 'interested' }))).toBe(1);
  });
});

describe('pickClosingSoon', () => {
  const soonOf = (jobs: Job[], featured: Job | null = null) =>
    pickClosingSoon(jobs, featured, now).map(({ opening }) => opening.id);

  it('has the ones that close within 14 days, the soonest first', () => {
    expect(
      soonOf([
        aJob(1, 90),
        aJob(2, 75, closesIn(14)),
        aJob(3, 90, closesIn(15)),
        aJob(4, 50, closesIn(0)),
        aJob(5, 60, closesIn(5)),
      ]),
    ).toEqual([4, 5, 2]);
  });

  it('has only the ones that fit, although others close before', () => {
    expect(
      soonOf([
        aJob(1, 49, closesIn(0)),
        aJob(2, null, closesIn(1)),
        aJob(3, 50, closesIn(7)),
      ]),
    ).toEqual([3]);
  });

  it('has the best score first when they close the same day', () => {
    expect(
      soonOf([aJob(1, 60, closesIn(2)), aJob(2, 90, closesIn(2))]),
    ).toEqual([2, 1]);
  });

  it('has 4 at most, without the featured one', () => {
    const jobs = [1, 2, 3, 4, 5, 6].map((id) => aJob(id, 80, closesIn(id)));
    expect(soonOf(jobs, jobs[1])).toEqual([1, 3, 4, 5]);
  });

  it('has only the ones to decide', () => {
    expect(
      soonOf([
        aJob(1, 90, closesIn(1), { status: 'applied' }),
        aJob(2, 90, closesIn(1), { status: 'discarded' }),
        aJob(3, 90, { ...closesIn(1), status: 'closed' }),
        aJob(4, 90, closesIn(1), { status: 'interested' }),
      ]),
    ).toEqual([4]);
  });
});

describe('greetingOf', () => {
  const greet = (...scores: (number | null)[]) =>
    greetingOf(
      scores.map((score, id) => aJob(id, score)),
      now,
    );

  it('counts the ones to apply to, with the words of their group', () => {
    expect(greet(90, 75, 60)).toEqual({
      title: 'Tenés 2 vacantes para aplicar ya',
      note: 'Suman 75 puntos o más. Son las que mejor encajan con tu perfil.',
      link: { group: 'apply', text: 'Ver cuáles son' },
    });
    expect(greet(90, 45)).toEqual({
      title: 'Tenés 1 vacante para aplicar ya',
      note: 'Suma 75 puntos o más. Es la que mejor encaja con tu perfil.',
      link: { group: 'apply', text: 'Ver cuál es' },
    });
  });

  it('goes to the ones to try when there is none of those', () => {
    expect(greet(74, 50)).toEqual({
      title: 'Tenés 2 para intentar',
      note: 'Suman de 50 a 74 puntos. Mirá qué te falta antes de postular.',
      link: { group: 'try', text: 'Ver cuáles son' },
    });
    expect(greet(60, 30, null)).toMatchObject({
      title: 'Tenés 1 para intentar',
      note: 'Suma de 50 a 74 puntos. Mirá qué te falta antes de postular.',
    });
  });

  it('says why there is nothing to apply to', () => {
    const title = 'Hoy no hay nada nuevo para aplicar';
    expect(greet(45)).toEqual({
      title,
      note: 'Las que te quedan por decidir suman menos de 50 puntos.',
      link: null,
    });
    expect(greet(45, null).note).toBe(
      'La IA todavía está leyendo algunas vacantes.',
    );
    expect(greet()).toEqual({
      title,
      note: 'No te queda ninguna por decidir.',
      link: null,
    });
  });

  it('counts only the ones to decide', () => {
    const jobs = [
      aJob(1, 90, {}, { status: 'applied' }),
      aJob(2, 90, { status: 'closed' }),
    ];
    expect(greetingOf(jobs, now).link).toBeNull();
  });
});

describe('the ones of other countries', () => {
  const here = [aJob(1, 90), aJob(2, 80), aJob(3, 60)];
  const chilean = aJob(4, 90, abroad(['CL']));

  it('are apart in the greeting', () => {
    expect(
      greetingOf([...here, chilean, aJob(5, 80, forLatam('PE'))], now),
    ).toEqual({
      title: 'Tenés 4 vacantes para aplicar ya',
      note: 'Suman 75 puntos o más:',
      link: null,
      places: [
        { pais: 'bo', count: 2, text: '2 son de Bolivia' },
        { pais: 'otros', count: 2, text: '2 son remotas de otros países' },
      ],
    });
    expect(greetingOf([aJob(1, 90), chilean], now).places).toEqual([
      { pais: 'bo', count: 1, text: '1 es de Bolivia' },
      { pais: 'otros', count: 1, text: '1 es remota de otros países' },
    ]);
  });

  it('change nothing when all are of one side', () => {
    expect(greetingOf(here, now).link?.group).toBe('apply');
    expect(greetingOf([chilean], now).link?.group).toBe('apply');
    expect(greetingOf([chilean], now).places).toBeUndefined();
  });

  it('are apart in the cover, only when there are', () => {
    expect(countByPlace([...here, chilean], now)).toEqual([
      { pais: 'bo', count: 2, text: 'en Bolivia' },
      { pais: 'otros', count: 1, text: 'remota de otros países' },
    ]);
    expect(countByPlace([chilean, aJob(5, 80, forLatam('PE'))], now)).toEqual([
      { pais: 'otros', count: 2, text: 'remotas de otros países' },
    ]);
    expect(countByPlace(here, now)).toEqual([]);
    // One that is not to apply to does not count.
    expect(countByPlace([...here, aJob(6, 60, abroad(['CL']))], now)).toEqual(
      [],
    );
  });
});

describe('seeAllText', () => {
  it.each([
    [[90, 75, 60], 'Ver las 2 para aplicar ya'],
    [[90, 45], 'Ver la vacante para aplicar ya'],
    [[74, null], 'Ver tus vacantes'],
    [[], 'Ver tus vacantes'],
  ])('%j says "%s"', (scores, text) => {
    const jobs = scores.map((score, id) => aJob(id, score));
    expect(seeAllText(jobs, now)).toBe(text);
  });
});

describe('pickClosingToday', () => {
  it('has the ones to decide that fit and close today, the best first', () => {
    const jobs = [
      aJob(1, 50, closesIn(0)),
      aJob(2, 60, closesIn(0)),
      aJob(3, 90, closesIn(0), { status: 'applied' }),
      aJob(4, 90, closesIn(1)),
      aJob(5, 90, { ...closesIn(0), status: 'closed' }),
      aJob(6, 90),
      aJob(7, 49, closesIn(0)),
      aJob(8, null, closesIn(0)),
    ];
    expect(
      pickClosingToday(jobs, now).map(({ opening }) => opening.id),
    ).toEqual([2, 1]);
  });
});
