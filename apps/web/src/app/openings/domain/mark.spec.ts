import { describe, expect, it } from 'vitest';
import { aJob } from '../../../testing/openings';
import {
  changeMessage,
  isInView,
  isToDecide,
  MARK_NAMES,
  readView,
  VIEWS,
} from './mark';
import type { MarkStatus } from './opening';

const now = new Date('2026-12-26T19:00:00.000Z');
const STATUSES: MarkStatus[] = [
  'new',
  'seen',
  'interested',
  'applied',
  'discarded',
];
const CLOSED = { status: 'closed' } as const;

describe('MARK_NAMES', () => {
  it('says of a new one that he did not see it, not that it is recent', () => {
    expect(STATUSES.map((status) => MARK_NAMES[status])).toEqual([
      'Sin ver',
      'Vista',
      'Me interesa',
      'Postulada',
      'Descartada',
    ]);
  });
});

describe('isToDecide', () => {
  it('is new, seen or interested, and open', () => {
    const open = STATUSES.filter((status) =>
      isToDecide(aJob(1, 80, {}, { status }), now),
    );
    expect(open).toEqual(['new', 'seen', 'interested']);
    const closed = STATUSES.filter((status) =>
      isToDecide(aJob(1, 80, CLOSED, { status }), now),
    );
    expect(closed).toEqual([]);
  });

  it('is over once its date has passed, although the API has it open', () => {
    const past = { closesAt: '2026-12-26T18:59:59.000Z' };
    expect(isToDecide(aJob(1, 80, past), now)).toBe(false);
  });
});

describe('isInView', () => {
  /** The marks that each view shows. */
  const shown = (opening: { status?: 'closed' }) =>
    Object.fromEntries(
      VIEWS.map((view) => [
        view.value,
        STATUSES.filter((status) =>
          isInView(aJob(1, 80, opening, { status }), view, now),
        ),
      ]),
    );

  it('puts each open job in its views', () => {
    expect(shown({})).toEqual({
      'por-decidir': ['new', 'seen', 'interested'],
      'me-interesan': ['interested'],
      postuladas: ['applied'],
      descartadas: ['discarded'],
      todas: STATUSES,
    });
  });

  it('keeps the closed ones, except in the ones to decide', () => {
    expect(shown(CLOSED)).toEqual({
      'por-decidir': [],
      'me-interesan': ['interested'],
      postuladas: ['applied'],
      descartadas: ['discarded'],
      todas: STATUSES,
    });
  });
});

describe('readView', () => {
  it('reads the value of the URL, and takes any other as to decide', () => {
    expect(readView('postuladas').name).toBe('Postuladas');
    expect(readView(undefined).name).toBe('Por decidir');
    expect(readView('hola').name).toBe('Por decidir');
  });
});

describe('changeMessage', () => {
  it.each([
    ['seen', 'interested', 'Guardada en Me interesan'],
    ['interested', 'seen', 'Ya no está en Me interesan'],
    ['seen', 'applied', 'Quedó como postulada. ¡Suerte!'],
    ['new', 'discarded', 'Descartada'],
    ['applied', 'seen', 'Volvió a las que tenés por decidir'],
    ['discarded', 'seen', 'Volvió a las que tenés por decidir'],
  ] as const)('from %s to %s says "%s"', (from, to, text) => {
    expect(changeMessage(from, to)).toBe(text);
  });
});
