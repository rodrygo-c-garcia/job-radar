import { describe, expect, it } from 'vitest';
import { aJob, aMatch } from '../../../testing/openings';
import type { MarkStatus } from './opening';
import { hiddenText, splitShown } from './shown';

const NOW = new Date('2026-12-20T15:00:00.000Z');
const ids = (jobs: { opening: { id: number } }[]) =>
  jobs.map(({ opening }) => opening.id);

const notFromHere = (id: number, status: MarkStatus = 'new') =>
  aJob(
    id,
    45,
    {},
    {
      status,
      match: aMatch({
        score: 45,
        brakes: [{ name: 'not-from-here', limit: 45 }],
      }),
    },
  );

describe('splitShown', () => {
  it('leaves out what has less than 35 points', () => {
    const { shown, hidden } = splitShown(
      [aJob(1, 0), aJob(2, 34), aJob(3, 35), aJob(4, 90)],
      NOW,
    );
    expect(ids(shown)).toEqual([3, 4]);
    expect(hidden).toBe(2);
  });

  it('leaves out what cannot be done from Bolivia, and not other limits', () => {
    const other = aMatch({
      score: 45,
      brakes: [{ name: 'main-technology-missing', limit: 45 }],
    });
    const { shown, hidden } = splitShown(
      [notFromHere(1), aJob(2, 45, {}, { match: other })],
      NOW,
    );
    expect(ids(shown)).toEqual([2]);
    expect(hidden).toBe(1);
  });

  it('keeps the ones that the AI has not read', () => {
    expect(ids(splitShown([aJob(1, null)], NOW).shown)).toEqual([1]);
  });

  it.each(['interested', 'applied', 'discarded'] as const)(
    'keeps one marked as %s',
    (status) => {
      const jobs = [aJob(1, 5, {}, { status }), notFromHere(2, status)];
      expect(splitShown(jobs, NOW)).toEqual({ shown: jobs, hidden: 0 });
    },
  );

  it('hides one that was only opened', () => {
    expect(splitShown([aJob(1, 5, {}, { status: 'seen' })], NOW).shown).toEqual(
      [],
    );
  });

  it('does not count the closed ones that it hides', () => {
    const closed = aJob(1, 5, { status: 'closed' });
    expect(splitShown([closed], NOW)).toEqual({ shown: [], hidden: 0 });
  });
});

describe('hiddenText', () => {
  it('says how many and why', () => {
    expect(hiddenText(0)).toBe('');
    expect(hiddenText(1)).toBe(
      'No te mostramos 1 vacante: tiene menos de 35 puntos o no la podés hacer desde Bolivia.',
    );
    expect(hiddenText(18)).toBe(
      'No te mostramos 18 vacantes: tienen menos de 35 puntos o no las podés hacer desde Bolivia.',
    );
  });
});
