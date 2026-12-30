import { describe, expect, it } from 'vitest';
import { isAcceptedLanguage, type OpeningText } from './opening-language.js';

const SPANISH =
  'Buscamos una persona con experiencia en el desarrollo de servicios. ' +
  'Vas a trabajar con los equipos de producto y con las áreas del negocio.';
const ENGLISH =
  'We are looking for an engineer with experience in the design of services. ' +
  'You will work with our product team and own the quality of the platform.';
const PORTUGUESE =
  'Buscamos uma pessoa com experiência no desenvolvimento dos serviços. ' +
  'Você vai trabalhar em um time do produto e não na área comercial.';

const ofChile: OpeningText = {
  title: 'Desarrollador Backend',
  description: SPANISH,
  location: 'Remote',
  country: 'CL',
  remote: true,
  acceptedFrom: ['latam'],
  language: 'unknown',
};
const accepts = (changes: Partial<OpeningText>) =>
  isAcceptedLanguage({ ...ofChile, ...changes });

describe('isAcceptedLanguage', () => {
  it.each([
    ['in Spanish', SPANISH],
    [
      'in Spanish without accents',
      'BUSCAMOS UNA PERSONA CON LAS GANAS DEL EQUIPO',
    ],
    [
      'with many English names of technologies',
      'Experiencia en Spring Boot, Clean Architecture, Event Driven Design, ' +
        'Continuous Integration, Infrastructure as Code, Machine Learning, ' +
        'REST APIs, Test Driven Development, Apache Kafka y Google Cloud. ' +
        'Manejo de Node.js, Next.js, React Native, Tailwind CSS y Design Systems ' +
        'para el desarrollo de la plataforma. Deseable: The Twelve-Factor App.',
    ],
    ['with a paragraph in English', `${SPANISH} ${SPANISH} ${ENGLISH}`],
  ])('accepts a text %s', (_case, description) => {
    expect(accepts({ description })).toBe(true);
    // Whatever the title and what the source says.
    expect(
      accepts({
        description,
        title: 'Senior Back-end Engineer',
        language: 'other',
      }),
    ).toBe(true);
  });

  it.each([
    ['in English', ENGLISH],
    ['in Portuguese', PORTUGUESE],
    [
      'with a sentence in Spanish',
      `${ENGLISH} ${ENGLISH} Trabajo con el equipo.`,
    ],
    [
      'in English under labels in Spanish',
      'Nivel: Senior\nJornada: Full time\nModalidad: Remoto\n' +
        `Países que acepta: El Salvador, Peru\nSalario: 2000 a 2800 USD por mes\n\nRequisitos\n${ENGLISH}`,
    ],
  ])('leaves out a text %s', (_case, description) => {
    expect(accepts({ description })).toBe(false);
    expect(
      accepts({ description, title: 'Desarrollador(a) Java', language: 'es' }),
    ).toBe(false);
  });

  it.each(['', 'Java, Spring Boot', 'Desarrollar en Java', 'Work in Java'])(
    'believes the source when the text is too short to tell: "%s"',
    (description) => {
      expect(accepts({ description, language: 'es' })).toBe(true);
      expect(accepts({ description, language: 'other' })).toBe(false);
      // In doubt it passes.
      expect(accepts({ description, language: 'unknown' })).toBe(true);
    },
  );

  it('accepts any language when the source does not ask for it', () => {
    expect(accepts({ description: ENGLISH, language: undefined })).toBe(true);
  });

  it.each<[string, Partial<OpeningText>]>([
    ['only for Bolivia', { acceptedFrom: ['BO'] }],
    [
      'of Bolivia by its place',
      { acceptedFrom: undefined, country: 'BO', location: 'Bolivia' },
    ],
    [
      'in one of his cities',
      {
        acceptedFrom: undefined,
        country: 'BO',
        location: 'Santa Cruz, Bolivia / Santiago, Chile',
      },
    ],
  ])('accepts any language in a job %s', (_case, place) => {
    expect(accepts({ description: ENGLISH, ...place })).toBe(true);
  });

  it.each<[string, Partial<OpeningText>]>([
    ['for the world', { acceptedFrom: ['world'] }],
    ['for several countries, and Bolivia', { acceptedFrom: ['BO', 'PE'] }],
  ])('asks for Spanish in a job %s', (_case, place) => {
    expect(accepts({ description: ENGLISH, ...place })).toBe(false);
  });
});
