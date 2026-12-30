import { describe, expect, it } from 'vitest';
import { SCORE_RULES } from '../../shared/domain/score-rules';
import { brakeText } from './brakes';

describe('brakeText', () => {
  it.each([
    ['remote', 'no', 'Ciudad de México', 'No se puede hacer desde Bolivia'],
    ['unknown', 'no', '', 'No se puede hacer desde Bolivia'],
    ['hybrid', 'yes', 'LA PAZ', 'Pide ir a la oficina en La Paz'],
    // True wherever the office is.
    ['on-site', 'no', 'Bogotá', 'Pide ir a la oficina en Bogotá'],
    ['hybrid', 'unknown', ' ', 'Pide ir a la oficina'],
    ['hybrid', 'unknown', 'Remoto', 'Pide ir a la oficina'],
  ])('says the place: %s, %s, "%s"', (mode, fromBolivia, location, text) => {
    const workplace = { mode, fromBolivia, evidence: '' };
    expect(
      brakeText('not-from-here', {
        location,
        workplace,
        acceptsBolivia: 'unknown',
      }),
    ).toBe(text);
  });

  it('does not say the no of the AI when the site says yes', () => {
    const textOf = (mode: string) =>
      brakeText('not-from-here', {
        location: 'Santiago',
        workplace: { mode, fromBolivia: 'no', evidence: '' },
        acceptsBolivia: 'yes',
      });
    expect(textOf('remote')).toBeNull();
    // An office is another problem.
    expect(textOf('hybrid')).toBe('Pide ir a la oficina en Santiago');
  });

  it('has words for every brake of the API', () => {
    const job = {
      location: '',
      workplace: null,
      acceptsBolivia: 'unknown' as const,
    };
    for (const name of Object.keys(SCORE_RULES.brakes)) {
      expect(brakeText(name, job), name).not.toBeNull();
    }
    expect(brakeText('something-new', job)).toBeNull();
  });
});
