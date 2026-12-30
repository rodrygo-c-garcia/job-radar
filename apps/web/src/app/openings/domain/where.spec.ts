import { describe, expect, it } from 'vitest';
import { abroad, anOpening, forLatam } from '../../../testing/openings';
import type { Opening } from './opening';
import {
  ANYWHERE,
  isInWhere,
  readWhere,
  type Where,
  whereKey,
  whereName,
  whereWords,
  wrongCityText,
} from './where';

/** What the address asks for. */
const at = (pais?: string, lugar?: string): Where =>
  readWhere(pais, lugar).where;

describe('readWhere', () => {
  it.each([
    [undefined, undefined, null, null],
    ['', '', null, null],
    // An address of before has only the place.
    [undefined, 'santa-cruz', 'bo', 'santa-cruz'],
    [undefined, 'cochabamba', 'bo', 'cochabamba'],
    [undefined, 'remoto', null, 'remoto'],
    ['bo', undefined, 'bo', null],
    ['bo', 'santa-cruz', 'bo', 'santa-cruz'],
    ['bo', 'remoto', 'bo', 'remoto'],
    ['cl', undefined, 'cl', null],
    ['CL', undefined, 'cl', null],
    ['mx', undefined, 'mx', null],
    ['otros', undefined, 'otros', null],
    ['latam', undefined, 'latam', null],
    // Not known, so it is as if it was not there.
    ['marte', 'santa-cruz', 'bo', 'santa-cruz'],
    ['zz', undefined, null, null],
    ['cl', 'la-paz', 'cl', null],
    [undefined, 'la-paz', null, null],
  ])('pais=%s and lugar=%s', (pais, lugar, country, place) => {
    expect(readWhere(pais, lugar)).toEqual({
      where: { country, place },
      isWrong: false,
      city: null,
    });
  });

  it('is not broken by a value that is twice in the address', () => {
    expect(at(['cl', 'pe'] as unknown as string)).toEqual(ANYWHERE);
  });

  it.each(['cl', 'CL', 'latam', 'otros'])(
    'keeps the country when the city is not of %s',
    (pais) => {
      expect(readWhere(pais, 'santa-cruz')).toEqual({
        where: { country: pais.toLowerCase(), place: null },
        isWrong: true,
        city: 'santa-cruz',
      });
    },
  );

  it('takes "remoto" away from another country, which is all remote', () => {
    expect(readWhere('cl', 'remoto')).toEqual({
      where: { country: 'cl', place: null },
      isWrong: true,
      city: null,
    });
  });
});

describe('wrongCityText', () => {
  it.each([
    ['cl', 'Santa Cruz es de Bolivia, así que te mostramos lo de Chile.'],
    ['latam', 'Santa Cruz es de Bolivia, así que te mostramos lo de LATAM.'],
    [
      'otros',
      'Santa Cruz es de Bolivia, así que te mostramos lo de otros países.',
    ],
  ])('says what is shown with %s', (pais, text) => {
    expect(wrongCityText('santa-cruz', at(pais))).toBe(text);
  });
});

describe('isInWhere', () => {
  const ALL: [string, Where][] = [
    ['todo', ANYWHERE],
    ['remoto', at('', 'remoto')],
    ['bo', at('bo')],
    ['santa-cruz', at('bo', 'santa-cruz')],
    ['cochabamba', at('bo', 'cochabamba')],
    ['bo remoto', at('bo', 'remoto')],
    ['otros', at('otros')],
    ['cl', at('cl')],
    ['pe', at('pe')],
    ['latam', at('latam')],
  ];
  const wheresOf = (opening: Partial<Opening>) =>
    ALL.filter(([, where]) => isInWhere(anOpening(opening), where)).map(
      ([name]) => name,
    );

  it.each<[string, Partial<Opening>, string[]]>([
    ['of Santa Cruz', {}, ['todo', 'bo', 'santa-cruz']],
    [
      'of Bolivia for all the region, which is in both',
      { location: '', acceptedCities: [], remote: true, region: 'latam' },
      ['todo', 'remoto', 'bo', 'bo remoto', 'latam'],
    ],
    ['of Chile', abroad(['CL']), ['todo', 'remoto', 'otros', 'cl']],
    [
      'of Chile and Peru',
      abroad(['CL', 'PE'], { region: 'latam' }),
      ['todo', 'remoto', 'otros', 'cl', 'pe', 'latam'],
    ],
    [
      'for LATAM, which is also of its main country',
      forLatam('PE'),
      ['todo', 'remoto', 'otros', 'pe', 'latam'],
    ],
    // Bolivia is where it can be done, not where it is.
    [
      'of Chile that names Bolivia',
      abroad(['CL', 'BO'], { region: 'latam' }),
      ['todo', 'remoto', 'otros', 'cl', 'latam'],
    ],
  ])('finds one %s', (_, opening, wheres) => {
    expect(wheresOf(opening)).toEqual(wheres);
  });
});

describe('the words of a place', () => {
  it.each([
    ['', '', 'Cualquier lugar', ''],
    ['', 'remoto', 'Todo lo remoto', 'para hacer remoto'],
    ['bo', '', 'Toda Bolivia', 'de Bolivia'],
    ['bo', 'cochabamba', 'Cochabamba', 'en Cochabamba'],
    ['bo', 'remoto', 'Bolivia, remoto', 'de Bolivia para hacer remoto'],
    ['otros', '', 'Otros países, remoto', 'de otros países'],
    ['pe', '', 'Perú, remoto', 'de Perú'],
    ['mx', '', 'México, remoto', 'de México'],
    ['latam', '', 'Remoto LATAM', 'para toda LATAM'],
  ])('pais=%s and lugar=%s is "%s"', (pais, lugar, name, words) => {
    expect(whereName(at(pais, lugar))).toBe(name);
    expect(whereWords(at(pais, lugar))).toBe(words);
  });

  it('has a key of its own', () => {
    const keys = [
      at(),
      at('', 'remoto'),
      at('bo'),
      at('bo', 'remoto'),
      at('cl'),
    ].map(whereKey);
    expect(new Set(keys).size).toBe(5);
  });
});
