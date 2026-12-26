import { describe, expect, it } from 'vitest';
import { aProfile } from '../../../testing/profile';
import {
  breakable,
  caseLink,
  isCurrent,
  isLive,
  loadedText,
  searchFacts,
  skillLists,
} from './profile-text';

const now = new Date('2026-12-26T20:00:00.000Z');

describe('skillLists', () => {
  it('goes from what he masters to what he only knows', () => {
    const profile = aProfile({
      skills: [
        { label: 'Backend', names: ['java', 'Hibernate', 'Clean Code'] },
      ],
    });
    expect(skillLists(profile)).toEqual({
      main: ['Java', 'Spring Boot'],
      others: [
        { title: 'También usaste', names: ['Docker'] },
        { title: 'Además, en tu CV', names: ['Hibernate'] },
        { title: 'Conocés por arriba', names: ['Python'] },
      ],
      practices: ['Clean Code'],
    });
  });

  it('names once what the CV repeats, and leaves out an empty list', () => {
    const profile = aProfile({
      alsoUsed: [],
      familiarOnly: [],
      skills: [
        { label: 'Uno', names: ['JAVA', 'Git', 'inventarios'] },
        { label: 'Dos', names: ['git', 'Spring Boot'] },
      ],
    });
    expect(skillLists(profile)).toEqual({
      main: ['Java', 'Spring Boot'],
      others: [{ title: 'Además, en tu CV', names: ['Git'] }],
      practices: [],
    });
  });

  it('takes the ways of working out of every list', () => {
    const profile = aProfile({
      strong: ['Java', 'hexagonal', 'multitenancy'],
      alsoUsed: ['microservices', 'Docker'],
      familiarOnly: ['SOLID'],
      skills: [{ label: 'Otros', names: ['Principios de diseño'] }],
    });
    expect(skillLists(profile)).toEqual({
      main: ['Java'],
      others: [{ title: 'También usaste', names: ['Docker'] }],
      practices: [
        'hexagonal',
        'multitenancy',
        'microservices',
        'Principios de diseño',
        'SOLID',
      ],
    });
  });

  describe('Además, en tu CV', () => {
    const extrasOf = (
      names: string[],
      changes: Parameters<typeof aProfile>[0] = {},
    ) =>
      skillLists(
        aProfile({ ...changes, skills: [{ label: 'CV', names }] }),
      ).others.find(({ title }) => title === 'Además, en tu CV')?.names ?? [];

    it('leaves out a name with all the words of one of another list', () => {
      expect(extrasOf(['JUnit 5', 'Git'], { alsoUsed: ['JUnit'] })).toEqual([
        'Git',
      ]);
      expect(
        extrasOf(['familiaridad con Kubernetes', 'Git'], {
          familiarOnly: ['Kubernetes'],
        }),
      ).toEqual(['Git']);
    });

    it('does the same with another name of the CV, in any order', () => {
      expect(extrasOf(['JUnit 5', 'JUnit'])).toEqual(['JUnit']);
      expect(extrasOf(['JUnit', 'JUnit 5'])).toEqual(['JUnit']);
    });

    it('keeps the shorter name, which says something else', () => {
      const listed = { alsoUsed: ['AWS S3'], notConfirmed: [] };
      expect(extrasOf(['AWS'], listed)).toEqual(['AWS']);
    });

    it('does not offer what is not confirmed', () => {
      expect(extrasOf(['AWS', 'Git'], { notConfirmed: ['AWS'] })).toEqual([
        'Git',
      ]);
    });

    it('keeps a technology that has a logo of its own', () => {
      expect(
        extrasOf(['Spring Security', 'GitHub Actions'], {
          strong: ['Spring'],
          alsoUsed: ['GitHub'],
        }),
      ).toEqual(['Spring Security', 'GitHub Actions']);
    });
  });
});

describe('searchFacts', () => {
  it('says what he looks for and with what', () => {
    expect(searchFacts(aProfile())).toEqual([
      {
        kind: 'target',
        name: 'Puesto',
        value: 'Desarrolladora backend semi senior',
      },
      { kind: 'place', name: 'Dónde', value: 'Santa Cruz, Cochabamba' },
      { kind: 'modality', name: 'Modalidad', value: 'Remoto, Híbrido' },
      { kind: 'years', name: 'Experiencia', value: '3 años' },
      {
        kind: 'degree',
        name: 'Estudios',
        value: 'Ingeniería de Sistemas, titulada',
      },
      { kind: 'language', name: 'Español', value: 'Nativo' },
      { kind: 'language', name: 'Inglés', value: 'Lectura técnica' },
    ]);
  });

  it.each([
    [1, '1 año'],
    [2.5, '2,5 años'],
    [0, 'Sin experiencia'],
  ])('writes %s years as "%s"', (yearsOfExperience, value) => {
    const facts = searchFacts(aProfile({ yearsOfExperience }));
    expect(facts).toContainEqual({
      kind: 'years',
      name: 'Experiencia',
      value,
    });
  });

  it('says in Spanish the usual names of a modality', () => {
    const modalities = ['on-site', 'Hybrid', 'remote', 'Por turnos'];
    expect(searchFacts(aProfile({ modalities }))).toContainEqual({
      kind: 'modality',
      name: 'Modalidad',
      value: 'Presencial, Híbrido, Remoto, Por turnos',
    });
  });

  it('leaves out what is empty', () => {
    const names = searchFacts(
      aProfile({ cities: [], modalities: [], degree: '' }),
    ).map(({ name }) => name);
    expect(names).toEqual(['Puesto', 'Experiencia', 'Español', 'Inglés']);
  });
});

describe('breakable', () => {
  it('lets a name break after its bars, and nowhere else', () => {
    expect(breakable('JPA/Hibernate')).toBe('JPA/\u200BHibernate');
    expect(breakable('CI/CD')).toBe('CI/\u200BCD');
    expect(breakable('Spring Boot')).toBe('Spring Boot');
  });
});

describe('caseLink', () => {
  const urls = {
    reservas: 'https://ana.example/reservas',
    viejo: 'http://ana.example/viejo',
    raro: 'javascript:alert(1)',
    archivo: 'file:///etc/hosts',
    roto: 'ana.example',
  };

  it('has the address of a case', () => {
    expect(caseLink(urls, 'reservas')).toBe('https://ana.example/reservas');
    expect(caseLink(urls, 'viejo')).toBe('http://ana.example/viejo');
  });

  it.each(['raro', 'archivo', 'roto', 'otro', 'constructor'])(
    'has none for %s',
    (id) => {
      expect(caseLink(urls, id)).toBeNull();
    },
  );

  it('has none when the API does not give them', () => {
    expect(caseLink(undefined, 'reservas')).toBeNull();
  });
});

describe('isCurrent', () => {
  it.each([
    ['mar 2024 - hoy', true],
    ['2024 - Actualidad', true],
    ['2023 – Presente', true],
    ['2022 - 2025', false],
    ['', false],
  ])('%s: %s', (dates, isNow) => {
    expect(isCurrent(dates)).toBe(isNow);
  });
});

describe('isLive', () => {
  it.each([
    ['En producción', true],
    ['EN PRODUCCION desde 2024', true],
    ['Desplegado, bajo seguimiento', true],
    ['En desarrollo', false],
    ['Prototipo', false],
    ['No está en producción', false],
  ])('%s: %s', (status, isUsed) => {
    expect(isLive(status)).toBe(isUsed);
  });
});

describe('loadedText', () => {
  it.each([
    ['2026-12-26T19:00:00.000Z', 'Cargado hoy a las 15:00'],
    ['2026-12-25T23:00:00.000Z', 'Cargado ayer a las 19:00'],
    ['2026-12-20T11:00:00.000Z', 'Cargado el 20 dic a las 7:00'],
  ])('%s is "%s"', (loadedAt, text) => {
    expect(loadedText(loadedAt, now)).toBe(text);
  });
});
