import { describe, expect, it } from 'vitest';
import { aProfile } from '../../../testing/profile';
import { loadedText, searchFacts, skillLists } from './profile-text';

const now = new Date('2026-12-26T20:00:00.000Z');

describe('skillLists', () => {
  it('goes from what he masters to what he only knows', () => {
    expect(skillLists(aProfile())).toEqual([
      { title: 'Lo que más usás', names: ['Java', 'Spring Boot'] },
      { title: 'También usaste', names: ['Docker'] },
      { title: 'Además, en tu CV', names: ['Hibernate'] },
      { title: 'Conocés por arriba', names: ['Python'] },
      { title: 'Rubros en los que trabajaste', names: ['Inventarios'] },
    ]);
  });

  it('names once what the CV repeats, and leaves out an empty list', () => {
    const profile = aProfile({
      alsoUsed: [],
      familiarOnly: [],
      domain: [],
      skills: [
        { label: 'Uno', names: ['JAVA', 'Git'] },
        { label: 'Dos', names: ['git', 'Spring Boot'] },
      ],
    });
    expect(skillLists(profile)).toEqual([
      { title: 'Lo que más usás', names: ['Java', 'Spring Boot'] },
      { title: 'Además, en tu CV', names: ['Git'] },
    ]);
  });
});

describe('searchFacts', () => {
  it('says what he looks for and with what', () => {
    expect(searchFacts(aProfile())).toEqual([
      { name: 'Puesto', value: 'Desarrolladora backend semi senior' },
      { name: 'Dónde', value: 'Santa Cruz, Cochabamba' },
      { name: 'Modalidad', value: 'Remoto, Híbrido' },
      { name: 'Experiencia', value: '3 años' },
      { name: 'Estudios', value: 'Ingeniería de Sistemas, titulada' },
      { name: 'Español', value: 'Nativo' },
      { name: 'Inglés', value: 'Lectura técnica' },
    ]);
  });

  it.each([
    [1, '1 año'],
    [2.5, '2,5 años'],
    [0, 'Sin experiencia'],
  ])('writes %s years as "%s"', (yearsOfExperience, value) => {
    const facts = searchFacts(aProfile({ yearsOfExperience }));
    expect(facts).toContainEqual({ name: 'Experiencia', value });
  });

  it('says in Spanish the usual names of a modality', () => {
    const modalities = ['on-site', 'Hybrid', 'remote', 'Por turnos'];
    expect(searchFacts(aProfile({ modalities }))).toContainEqual({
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

describe('loadedText', () => {
  it.each([
    ['2026-12-26T19:00:00.000Z', 'Cargado hoy a las 15:00'],
    ['2026-12-25T23:00:00.000Z', 'Cargado ayer a las 19:00'],
    ['2026-12-20T11:00:00.000Z', 'Cargado el 20 dic a las 7:00'],
  ])('%s is "%s"', (loadedAt, text) => {
    expect(loadedText(loadedAt, now)).toBe(text);
  });
});
