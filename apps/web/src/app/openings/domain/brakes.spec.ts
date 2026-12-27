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
    expect(brakeText('not-from-here', { location, workplace })).toBe(text);
  });

  it('has words for every brake of the API', () => {
    const job = { location: '', workplace: null };
    for (const name of Object.keys(SCORE_RULES.brakes)) {
      expect(brakeText(name, job), name).not.toBeNull();
    }
    expect(brakeText('something-new', job)).toBeNull();
  });
});
