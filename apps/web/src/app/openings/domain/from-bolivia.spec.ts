import { describe, expect, it } from 'vitest';
import { abroad, aMatch, anOpening, forLatam } from '../../../testing/openings';
import { fromBolivia } from './from-bolivia';
import type { Opening, Workplace } from './opening';

const url = 'https://www.getonbrd.com/jobs/1';
const PLACE_BRAKE = { name: 'not-from-here', limit: 45 };

describe('fromBolivia', () => {
  const answerOf = (
    opening: Partial<Opening>,
    workplace: Partial<Workplace> | null,
    brakes = [] as { name: string; limit: number }[],
  ) =>
    fromBolivia({
      opening: anOpening({ ...abroad(['CL']), url, ...opening }),
      match: aMatch({
        brakes,
        workplace: workplace && {
          mode: 'remote',
          fromBolivia: 'unknown',
          evidence: '',
          ...workplace,
        },
      }),
    });

  it('is not asked for a job of Bolivia', () => {
    expect(
      answerOf({ country: 'BO', countries: ['BO'] }, { fromBolivia: 'yes' }),
    ).toBeNull();
  });

  it('has the words of the posting that say yes', () => {
    const quote = 'Podés vivir en cualquier país.';
    const said = { fromBolivia: 'yes', evidence: quote };
    const yes = {
      kind: 'yes',
      answer: 'Sí, lo dice el aviso',
      quote,
      note: '',
    };
    expect(answerOf({}, said)).toEqual(yes);
    expect(answerOf({ acceptsBolivia: 'yes' }, said)).toEqual(yes);
  });

  it.each(['no', 'unknown', 'yes'])(
    'believes the yes of the site when the AI says %s',
    (said) => {
      // The words of a no are not shown either.
      const evidence = said === 'yes' ? '' : 'Residencia en Chile';
      expect(
        answerOf({ acceptsBolivia: 'yes' }, { fromBolivia: said, evidence }),
      ).toEqual({
        kind: 'yes',
        answer: 'Sí, podés postular',
        quote: '',
        note: 'Lo dice Get on Board.',
      });
    },
  );

  it('says that a yes without words is of the AI', () => {
    expect(answerOf({}, { fromBolivia: 'yes' })).toEqual({
      kind: 'yes',
      answer: 'Sí, podés postular',
      quote: '',
      note: 'Así lo entendió la IA al leer el aviso.',
    });
  });

  it('says to ask when the posting is not clear', () => {
    const answer = 'El aviso no lo aclara: preguntalo antes de postular';
    expect(answerOf({}, {})).toEqual({
      kind: 'unknown',
      answer,
      quote: '',
      note: 'Solo dice que el trabajo es remoto. Por eso el lugar no le pone un tope al puntaje.',
    });
    expect(answerOf({}, { mode: 'unknown', evidence: 'Chile' })).toEqual({
      kind: 'unknown',
      answer,
      quote: 'Chile',
      note: 'Por eso el lugar no le pone un tope al puntaje.',
    });
  });

  it('says a no with its words and its limit', () => {
    const quote = 'Es requisito residir en Chile.';
    const note = 'Por eso el puntaje tiene un tope de 45 puntos.';
    const said = { fromBolivia: 'no', evidence: quote };
    expect(answerOf({}, said, [PLACE_BRAKE])).toEqual({
      kind: 'no',
      answer: 'No, piden vivir en Chile',
      quote,
      note,
    });
    expect(answerOf({ countries: ['CL', 'PE'] }, said)?.answer).toBe(
      'No, piden vivir en Chile o Perú',
    );
    // Of a company of Chile, which can be asking for another country.
    expect(answerOf(forLatam('CL'), said)?.answer).toBe(
      'No, piden vivir en otro país',
    );
  });

  it('says that it is in an office, also when the rest is not clear', () => {
    expect(answerOf({}, { mode: 'hybrid' }, [PLACE_BRAKE])).toMatchObject({
      kind: 'no',
      answer: 'No, pide ir a la oficina en Santiago',
      note: 'Por eso el puntaje tiene un tope de 45 puntos.',
    });
    // A low score has no limit that acts, and the office is as far.
    expect(answerOf({}, { mode: 'hybrid' })).toEqual(
      answerOf({}, { mode: 'hybrid' }, [PLACE_BRAKE]),
    );
    // One in his cities is not away.
    expect(
      answerOf({ acceptedCities: ['Santa Cruz'] }, { mode: 'hybrid' })?.kind,
    ).toBe('unknown');
  });

  it('believes an office abroad more than the yes of the site', () => {
    const office = { mode: 'on-site', evidence: 'Presencial en Santiago' };
    const opening = { acceptsBolivia: 'yes', location: 'Santiago' } as const;
    expect(answerOf(opening, office, [PLACE_BRAKE])).toMatchObject({
      kind: 'no',
      answer: 'No, pide ir a la oficina en Santiago',
      quote: 'Presencial en Santiago',
    });
  });

  it('says only what the site knows before the AI reads it', () => {
    const answer = (acceptsBolivia: Opening['acceptsBolivia']) =>
      fromBolivia({
        opening: anOpening({ ...abroad(['CL']), url, acceptsBolivia }),
        match: null,
      });
    expect(answer('unknown')).toBeNull();
    expect(answer('yes')?.note).toBe('Lo dice Get on Board.');
    expect(answer('no')).toEqual({
      kind: 'no',
      answer: 'No, piden vivir en Chile',
      quote: '',
      note: '',
    });
  });

  it('says nothing for an analysis that was not asked for the place', () => {
    expect(answerOf({}, null)).toBeNull();
    expect(answerOf({ acceptsBolivia: 'yes' }, null)?.kind).toBe('yes');
  });
});
