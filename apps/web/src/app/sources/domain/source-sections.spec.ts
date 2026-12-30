import { describe, expect, it } from 'vitest';
import { aSource } from '../../../testing/sources';
import { countryText, sectionOf, sectionText } from './source-sections';

describe('the sections of the sites', () => {
  it.each([
    ['BO', 'bolivia', null],
    ['CL', 'otros', 'Chile'],
    ['UY', 'otros', 'Uruguay'],
    [null, 'otros', 'Varios países'],
  ])('a site of %s is in "%s"', (country, section, text) => {
    const source = aSource({ country });
    expect(sectionOf(source)).toBe(section);
    // In the ones of Bolivia, its section already says it.
    expect(countryText(source)).toBe(text);
  });

  it.each([
    [16, 5, '16 sitios, 5 vacantes encajan con tu CV'],
    [1, 1, '1 sitio, 1 vacante encaja con tu CV'],
    [1, 0, '1 sitio, ninguna vacante encaja con tu CV'],
    [2, null, '2 sitios'],
  ])('%i sites with %s jobs', (sites, fits, text) => {
    expect(sectionText(sites, fits)).toBe(text);
  });
});
