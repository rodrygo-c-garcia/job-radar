import { describe, expect, it } from 'vitest';
import { copyCases, copyCv, readSite } from './portfolio-copy.js';

// Invented people and projects. The tests give them any shape.
// oxlint-disable-next-line typescript/no-explicit-any
type Content = any;

const SITE = 'https://ana.example.com';

const cvSource = (): Content => ({
  lang: 'es',
  output: 'cv-hunter2.pdf',
  contact: { email: 'hunter2@example.com', phone: 'hunter2' },
  name: 'hunter2',
  headline: 'Desarrolladora **backend**',
  sections: { skills: 'hunter2' },
  photo: 'hunter2',
  experience: [
    {
      role: 'Desarrolladora',
      company: 'Hoteles Inventados',
      dates: '2022 - 2025',
      stack: 'Java, Angular',
      bullets: [' Diseñé la **API** de reservas. '],
      manager: 'hunter2',
    },
  ],
  education: [
    {
      title: 'Sistemas',
      institution: 'Universidad Inventada',
      dates: '2017',
      grade: 'hunter2',
    },
  ],
  skills: [{ label: 'Backend', value: 'Java', level: 'hunter2' }],
  languages: ['**Español** nativo'],
});

const caseSource = (): Content => ({
  slug: 'inventario-simple',
  number: 'hunter2',
  name: 'Inventario Simple',
  year: '2024',
  status: 'shipped',
  siteUrl: 'https://hunter2.example.com/',
  stack: ['Java', 'Angular'],
  stackFuture: ['Redis'],
  frame: 'hunter2',
  text: {
    es: {
      title: 'hunter2',
      org: 'hunter2',
      status: 'En producción',
      role: 'Desarrollo completo',
      summary: 'Inventario para **tiendas pequeñas** y **medianas**.',
      problem: 'El stock quedaba en **negativo**.',
      decisions: [
        {
          pattern: 'Bloqueo **optimista**',
          quote: 'Nunca la misma unidad',
          why: 'Los choques son **raros**.',
          tradeoff: 'hunter2',
        },
        { pattern: 'Monolito', quote: 'Un despliegue' },
      ],
      testing: 'Con una base **real**.',
      contribution: ['**API**', 'Panel'],
      outcome: 'Lo usan **3 tiendas**.',
      lessons: 'Medir **antes**.',
      next: 'hunter2',
    },
    en: { summary: 'hunter2' },
  },
});

describe('copyCv', () => {
  it('copies only the allowed fields, with their texts as they are', () => {
    expect(copyCv(cvSource())).toEqual({
      lang: 'es',
      headline: 'Desarrolladora **backend**',
      experience: [
        {
          role: 'Desarrolladora',
          company: 'Hoteles Inventados',
          dates: '2022 - 2025',
          stack: 'Java, Angular',
          bullets: [' Diseñé la **API** de reservas. '],
        },
      ],
      education: [
        {
          title: 'Sistemas',
          institution: 'Universidad Inventada',
          dates: '2017',
        },
      ],
      skills: [{ label: 'Backend', value: 'Java' }],
      languages: ['**Español** nativo'],
    });
  });

  it.each<[string, (cv: Content) => void]>([
    ['headline', (cv) => delete cv.headline],
    ['languages', (cv) => delete cv.languages],
    ['languages.0', (cv) => (cv.languages = [{ hunter2: 'hunter2' }])],
    ['experience.0.bullets', (cv) => (cv.experience[0].bullets = 'hunter2')],
  ])('refuses a wrong %s, without its value', (field, change) => {
    const cv = cvSource();
    change(cv);
    expect(() => copyCv(cv)).toThrow(
      `cv/data/es.json: wrong shape\n  ${field}: `,
    );
    expect(() => copyCv(cv)).not.toThrow(/hunter2/);
  });
});

describe('copyCases', () => {
  it('copies only the allowed fields, in Spanish and without highlights', () => {
    expect(copyCases([caseSource()], SITE)).toEqual([
      {
        name: 'Inventario Simple',
        year: '2024',
        url: 'https://ana.example.com/work/inventario-simple/',
        status: 'En producción',
        role: 'Desarrollo completo',
        stack: ['Java', 'Angular'],
        planned: ['Redis'],
        summary: 'Inventario para tiendas pequeñas y medianas.',
        problem: 'El stock quedaba en negativo.',
        decisions: [
          {
            pattern: 'Bloqueo optimista',
            quote: 'Nunca la misma unidad',
            why: 'Los choques son raros.',
          },
          { pattern: 'Monolito', quote: 'Un despliegue' },
        ],
        testing: 'Con una base real.',
        contribution: ['API', 'Panel'],
        outcome: 'Lo usan 3 tiendas.',
        lessons: 'Medir antes.',
      },
    ]);
  });

  it('says that nothing is planned nor tested when the case does not say it', () => {
    const source = caseSource();
    delete source.stackFuture;
    delete source.text.es.testing;
    expect(copyCases([source], SITE)).toMatchObject([
      { planned: [], testing: null },
    ]);
  });

  it.each<[string, (item: Content) => void]>([
    ['cases.0.year', (item) => (item.year = null)],
    ['cases.0.text.es', (item) => delete item.text.es],
    ['cases.0.text.es.role', (item) => (item.text.es.role = ['hunter2'])],
  ])('refuses a wrong %s, without its value', (field, change) => {
    const item = caseSource();
    change(item);
    const copy = () => copyCases([item], SITE);
    expect(copy).toThrow(`src/data/cases.ts: wrong shape\n  ${field}: `);
    expect(copy).not.toThrow(/hunter2/);
  });

  it('refuses a file without cases', () => {
    expect(() => copyCases(undefined, SITE)).toThrow(
      'src/data/cases.ts: wrong shape\n  cases: ',
    );
    expect(() => copyCases([], SITE)).toThrow(
      'src/data/cases.ts: wrong shape\n  cases: ',
    );
  });
});

describe('readSite', () => {
  it.each([
    `export default defineConfig({\n  site: "${SITE}",\n});`,
    `export default { site: '${SITE}/' };`,
  ])('finds the address of the portfolio', (config) => {
    expect(readSite(config)).toBe(SITE);
  });

  it.each(['export default {};', "// site: 'https://old.example.com'", ''])(
    'refuses a configuration without it',
    (config) => {
      expect(() => readSite(config)).toThrow(
        'astro.config.mjs: it has no line with the site',
      );
    },
  );
});
