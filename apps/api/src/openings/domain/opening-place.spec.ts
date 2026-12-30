import { describe, expect, it } from 'vitest';
import {
  findAcceptedCities,
  findMainCities,
  isAcceptedPlace,
  type OpeningPlace,
} from './opening-place.js';

const elsewhere: OpeningPlace = {
  title: 'DESARROLLADOR DE SOFTWARE',
  description: 'Texto inventado.',
  location: 'LA PAZ',
  country: 'BO',
  remote: false,
};

describe('isAcceptedPlace', () => {
  it.each([
    'SANTA CRUZ DE LA SIERRA',
    'Santa Cruz',
    'COCHABAMBA',
    'Cóchabamba, Bolivia',
    'La Paz / Santa  Cruz',
  ])('accepts %s in Bolivia', (location) => {
    expect(isAcceptedPlace({ ...elsewhere, location })).toBe(true);
  });

  it.each([
    ['LA PAZ', 'BO'],
    ['', 'BO'],
    ['SANTA CRUZ DE LA SIERRA', 'ES'],
    ['Cochabamba', 'PE'],
  ])('rejects "%s" in %s', (location, country) => {
    expect(isAcceptedPlace({ ...elsewhere, location, country })).toBe(false);
  });

  const modes = [
    ['on site', { description: 'Modalidad presencial.' }],
    ['hybrid', { description: 'Modalidad híbrida.' }],
    ['remote', { remote: true }],
  ] as const;

  it.each([
    'Montero',
    'WARNES',
    'La Guardia',
    'Cotoca, Santa Cruz',
    'El Torno (Santa Cruz)',
    'Porongo',
    'Portachuelo',
    'Mineros',
    'Camiri - Bolivia',
    'Pailón',
    'Charagua',
    'Comarapa',
    'Quillacollo',
    'Sacaba, Cochabamba',
    'Tiquipaya',
    'Colcapirhua',
    'Vinto',
    'Montero y La Paz',
    'Ciudad de Montero',
    'Montero Bolivia',
    'Parque Industrial Warnes',
    'Zona Santa Cruz',
    'Zona: Santa Cruz',
    'Avda. Brasil 120, Cochabamba',
    'C/ España, Cochabamba',
    'Edif. Panamá, Santa Cruz',
    'Edif. Panamá, Of. C, Santa Cruz',
    'Av. Cochabamba, Santa Cruz',
    'Cochabamba, Plazuela Colombia',
    'Cochabamba, calle Jordán',
    // A country beside it never takes it away.
    'Santa Cruz o Lima, Perú',
    'Santa Cruz, Cochabamba or Bogota, Colombia',
  ])('accepts %s in the three ways of working', (location) => {
    for (const [, mode] of modes) {
      expect(isAcceptedPlace({ ...elsewhere, ...mode, location })).toBe(true);
    }
  });

  it.each([
    'La Paz',
    'El Alto',
    'Tarija',
    'Vinto, Oruro',
    '',
    'La Paz, Edif. Santa Cruz',
    'La Paz, C/ Santa Cruz 120',
    'Calle Santa Cruz, La Paz',
    'Av. Warnes, La Paz',
    'Av. Warnes 123, La Paz',
    'Calle Ignacio Warnes, La Paz',
    'Edificio Montero, La Paz',
    'Centros mineros, Potosí',
  ])('accepts "%s" only when it is remote', (location) => {
    expect(
      modes.map(([, mode]) =>
        isAcceptedPlace({ ...elsewhere, ...mode, location }),
      ),
    ).toEqual([false, false, true]);
  });

  it.each([
    ['La Guardia, New York', 'US'],
    ['La Guardia', 'VE'],
    ['Montero', 'MX'],
    ['Santa Cruz', 'CL'],
    ['Santa Cruz de Tenerife', 'ES'],
  ])('is not fooled by "%s" in %s', (location, country) => {
    expect(isAcceptedPlace({ ...elsewhere, location, country })).toBe(false);
  });

  describe('with the name of his city in another country', () => {
    it.each([
      'Santa Cruz, Chile',
      'Santa Cruz, Argentina',
      'Santa Cruz - Chile',
      'Santa Cruz (Chile)',
      'SANTA CRUZ, CHILE',
      'Santa Cruz, Colchagua, Chile',
      'Cochabamba, Perú',
      'Montero, México',
      'Santa Cruz, Chile / Lima, Perú',
    ])('rejects "%s" in the three ways of working', (location) => {
      for (const [, mode] of modes) {
        expect(isAcceptedPlace({ ...elsewhere, ...mode, location })).toBe(
          false,
        );
      }
    });

    it.each([
      'Santa Cruz, Bolivia',
      'Santa Cruz / Santiago, Chile',
      'Santa Cruz/Lima, Perú',
      'Santiago, Chile / Santa Cruz',
      'Santa Cruz, Chile o Santa Cruz, Bolivia',
      'Cochabamba, Bolivia; Bogotá, Colombia',
      'Bolivia, Chile, Santa Cruz',
      'Santa Cruz, LATAM, Chile',
      'Cochabamba (US/Canada hours)',
      'Cochabamba, US time zones',
      'C/ España, Cochabamba / Lima, Perú',
    ])('still accepts "%s"', (location) => {
      for (const [, mode] of modes) {
        expect(isAcceptedPlace({ ...elsewhere, ...mode, location })).toBe(true);
      }
    });
  });

  describe('when the source says as data who is accepted', () => {
    const santiago = { country: 'CL', location: 'Santiago, Chile' };

    it.each([['BO'], ['CL', 'BO'], ['latam'], ['world']])(
      'accepts a remote job for %s, whatever its place says',
      (...acceptedFrom) => {
        const job = { ...elsewhere, ...santiago, acceptedFrom };
        expect(isAcceptedPlace({ ...job, remote: true })).toBe(true);
        expect(isAcceptedPlace({ ...job, title: 'QA (Remoto)' })).toBe(true);
        // An office is still where it is.
        expect(isAcceptedPlace(job)).toBe(false);
      },
    );

    it.each<Partial<OpeningPlace>>([
      { remote: true },
      { remote: true, location: 'LATAM' },
      { remote: true, title: 'QA Engineer (Remote LATAM)' },
      { location: 'Santa Cruz', country: 'BO' },
    ])('rejects one that is not for Bolivia, with %j', (changes) => {
      const job = { ...elsewhere, ...santiago, ...changes };
      expect(isAcceptedPlace({ ...job, acceptedFrom: ['CL', 'PE'] })).toBe(
        false,
      );
    });

    it('uses the words of the place when it says nothing', () => {
      const job = { ...elsewhere, remote: true, acceptedFrom: [] };
      expect(isAcceptedPlace({ ...job, ...santiago })).toBe(false);
      expect(isAcceptedPlace({ ...job, country: 'CL', location: '' })).toBe(
        true,
      );
    });
  });

  describe('outside his cities', () => {
    it.each<Partial<OpeningPlace>>([
      { location: 'La Paz (híbrido)' },
      { location: 'El Alto', title: 'Developer (Hybrid)' },
      { location: 'Hybrid' },
    ])('does not take hybrid for remote in %j', (changes) => {
      expect(isAcceptedPlace({ ...elsewhere, ...changes })).toBe(false);
    });

    it.each<Partial<OpeningPlace>>([
      { location: 'Remoto / Híbrido' },
      { location: 'Remote/Hybrid' },
      { title: 'Desarrollador Mobile Híbrido (Remoto)' },
      { description: '100% remoto' },
      { country: 'US', location: 'Remote' },
      { country: 'PE', location: 'Lima', remote: true },
      { country: 'US', location: 'LATAM', remote: true },
      {
        country: 'MX',
        location: 'Mexico',
        title: 'QA Engineer (Remote LATAM)',
      },
    ])('accepts the remote job %j', (changes) => {
      expect(isAcceptedPlace({ ...elsewhere, ...changes })).toBe(true);
    });

    it.each<Partial<OpeningPlace>>([
      { location: 'Remote - Mexico' },
      { location: 'Remoto (solo Colombia)' },
      { location: 'Bogotá, Colombia', country: 'CO', remote: true },
      { location: 'Bogotá, Colombia', description: '100% remoto' },
    ])('rejects the job of another country %j', (changes) => {
      expect(isAcceptedPlace({ ...elsewhere, ...changes })).toBe(false);
    });

    it.each([
      'Hybrid option available for people in Santa Cruz',
      'Hybrid frameworks are a plus',
      '15 días de vacaciones',
      '3 días presenciales en La Paz',
      'We are a fully remote, US-based company',
      'Must be authorized to work in the US',
      'Deseable vivir en Colombia',
      'You must reside in Colombia. US only.',
      'Modalidad híbrida, no es remoto',
    ])('never loses a remote job for its text "%s"', (description) => {
      const job = { ...elsewhere, description };
      expect(isAcceptedPlace({ ...job, remote: true })).toBe(true);
      expect(isAcceptedPlace({ ...job, title: 'Developer (Remote)' })).toBe(
        true,
      );
      expect(
        isAcceptedPlace({ ...job, country: 'US', location: 'Remote' }),
      ).toBe(true);
    });
  });
});

describe('findAcceptedCities', () => {
  it.each([
    ['Santa Cruz', ['Santa Cruz']],
    ['Santa Cruz de la Sierra, La Paz', ['Santa Cruz']],
    // Here "Santa Cruz" and "Cochabamba" are the departments.
    ['Warnes, Santa Cruz', ['Warnes']],
    ['Quillacollo - Cochabamba', ['Quillacollo']],
    ['Warnes, Santa Cruz de la Sierra', ['Santa Cruz', 'Warnes']],
    ['Ciudad de Montero', ['Montero']],
    ['La Paz', []],
    ['Santa Cruz, Chile', []],
    // Only the city of the other country is left out.
    ['Santa Cruz, Chile / Cochabamba', ['Cochabamba']],
  ])('finds in "%s" %j', (location, expected) => {
    expect(findAcceptedCities({ location, country: 'BO' })).toEqual(expected);
  });
});

describe('findMainCities', () => {
  it.each([
    ['SANTA CRUZ DE LA SIERRA', ['Santa Cruz']],
    ['Montero', ['Santa Cruz']],
    ['Warnes, Santa Cruz', ['Santa Cruz']],
    ['Warnes, Santa Cruz de la Sierra', ['Santa Cruz']],
    ['Montero / Warnes', ['Santa Cruz']],
    ['Quillacollo', ['Cochabamba']],
    ['Sacaba, Cochabamba', ['Cochabamba']],
    ['Santa Cruz / Cochabamba', ['Santa Cruz', 'Cochabamba']],
    ['Quillacollo o Montero', ['Santa Cruz', 'Cochabamba']],
    ['La Paz / Montero', ['Santa Cruz']],
    ['La Paz', []],
    ['LATAM', []],
    ['', []],
    ['Vinto, Oruro', []],
    ['Av. Warnes, La Paz', []],
    ['Santa Cruz, Chile', []],
  ])('puts "%s" in %j', (location, expected) => {
    expect(findMainCities({ location, country: 'BO' })).toEqual(expected);
  });

  it('is not fooled by the same name in another country', () => {
    expect(findMainCities({ location: 'Montero', country: 'MX' })).toEqual([]);
  });
});
