import { describe, expect, it } from 'vitest';
import { groupOpenings, headline } from './groups';
import type { ListedOpening, Match, Opening } from './opening';

const now = new Date('2026-12-26T19:00:00.000Z');

function listed(
  id: number,
  score: number | null,
  changes: Partial<Opening> = {},
): ListedOpening {
  const level = (value: number): Match['level'] =>
    value >= 75 ? 'apply' : value >= 50 ? 'try' : 'low';
  return {
    opening: {
      id,
      title: `Vacante ${id}`,
      company: 'Empresa Inventada',
      location: 'Santa Cruz',
      remote: false,
      url: 'https://empleos.example/1',
      postedAt: '2026-12-01T15:00:00.000Z',
      closesAt: null,
      acceptedPlace: true,
      status: 'open',
      ...changes,
    },
    match: score === null ? null : { score, level: level(score), reason: '' },
  };
}

const idsOf = (openings: ListedOpening[]) =>
  groupOpenings(openings).map(({ name, openings: rows }) => [
    name,
    rows.map(({ opening }) => opening.id),
  ]);

describe('groupOpenings', () => {
  it('goes from the best level to the ones without analysis', () => {
    expect(
      idsOf([listed(1, null), listed(2, 49), listed(3, 50), listed(4, 75)]),
    ).toEqual([
      ['apply', [4]],
      ['try', [3]],
      ['low', [2]],
      ['pending', [1]],
    ]);
  });

  it('leaves out the empty groups', () => {
    expect(idsOf([listed(1, 20)])).toEqual([['low', [1]]]);
    expect(idsOf([])).toEqual([]);
  });

  it('puts the highest score first, then the one that closes first', () => {
    const january = { closesAt: '2027-01-05T03:59:59.000Z' };
    const december = { closesAt: '2026-12-29T03:59:59.000Z' };
    expect(
      idsOf([
        listed(1, 45, january),
        listed(2, 45),
        listed(3, 45, december),
        listed(4, 48),
      ]),
    ).toEqual([['low', [4, 3, 1, 2]]]);
  });

  it('puts the newest first when no date tells them apart', () => {
    const newer = { postedAt: '2026-12-20T15:00:00.000Z' };
    expect(idsOf([listed(1, 45), listed(2, 45, newer)])).toEqual([
      ['low', [2, 1]],
    ]);
    expect(idsOf([listed(1, null), listed(2, null, newer)])).toEqual([
      ['pending', [2, 1]],
    ]);
  });

  it('does not change what it gets', () => {
    const openings = [listed(1, 45), listed(2, 90)];
    groupOpenings(openings);
    expect(openings.map(({ opening }) => opening.id)).toEqual([1, 2]);
  });
});

describe('headline', () => {
  it.each([
    [[], 'Hoy no hay ninguna para aplicar ya'],
    [[74, null], 'Hoy no hay ninguna para aplicar ya'],
    [[90, 45], 'Hay 1 vacante para aplicar ya'],
    [[90, 75, 45], 'Hay 2 vacantes para aplicar ya'],
  ])('%j says "%s"', (scores, text) => {
    const openings = scores.map((score, id) => listed(id, score));
    expect(headline(openings, now)).toBe(text);
  });

  it('does not count the closed ones, which nobody can apply to', () => {
    const openings = [listed(1, 90), listed(2, 90, { status: 'closed' })];
    expect(headline(openings, now)).toBe('Hay 1 vacante para aplicar ya');
  });
});
