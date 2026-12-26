import { describe, expect, it } from 'vitest';
import {
  buildCandidateProfile,
  serializeProfile,
  type PortfolioCaseSource,
  type ProfileSources,
} from './candidate-profile.js';

const shop: PortfolioCaseSource = {
  name: 'Tienda Inventada',
  year: '2024',
  url: 'https://tienda.ana-perez.example/',
  status: 'En producción',
  role: 'Backend',
  stack: ['Java', 'Redis'],
  planned: ['Elasticsearch'],
  summary: 'Una tienda.',
  problem: 'Vender en línea.',
  decisions: [
    { pattern: 'Outbox', quote: 'Nada se pierde', why: 'Hay reintentos.' },
    { pattern: 'Monolito', quote: 'Lo simple primero' },
  ],
  testing: null,
  contribution: ['Diseñé la API.'],
  outcome: 'Funciona.',
  lessons: 'Medir antes.',
};

function sourcesWith({
  profile,
  cv,
  cases = [shop],
}: {
  profile?: Partial<ProfileSources['profile']>;
  cv?: Partial<ProfileSources['cv']>;
  cases?: PortfolioCaseSource[];
} = {}): ProfileSources {
  return {
    profile: {
      target: 'Backend semi senior',
      yearsOfExperience: 3,
      degree: 'Ingeniería inventada, titulada',
      cities: ['Santa Cruz'],
      modalities: ['Remoto'],
      strong: ['Java'],
      domain: ['Comercio'],
      alsoUsed: ['Docker'],
      familiarOnly: ['Go'],
      notConfirmed: ['Kubernetes'],
      limits: ['Sin viajes'],
      languages: { spanish: 'Nativo', english: 'B1' },
      ...profile,
    },
    cv: {
      experience: [
        {
          role: 'Desarrolladora',
          company: 'Empresa Inventada',
          dates: '2021 - 2024',
          stack: 'Java, PostgreSQL',
          bullets: ['Hice una API.'],
        },
      ],
      education: [
        { title: 'Ingeniería', institution: 'U. Inventada', dates: '2020' },
      ],
      skills: [{ label: 'Backend', value: 'Java, Docker.' }],
      ...cv,
    },
    portfolio: { cases },
  };
}

const build = (changes?: Parameters<typeof sourcesWith>[0]) =>
  buildCandidateProfile(sourcesWith(changes));

describe('buildCandidateProfile', () => {
  it('joins the three sources, with the lists of the CV as names', () => {
    expect(build().profile).toEqual({
      ...sourcesWith().profile,
      experience: [
        {
          role: 'Desarrolladora',
          company: 'Empresa Inventada',
          dates: '2021 - 2024',
          stack: ['Java', 'PostgreSQL'],
          bullets: ['Hice una API.'],
        },
      ],
      education: sourcesWith().cv.education,
      skills: [{ label: 'Backend', names: ['Java', 'Docker'] }],
      cases: [{ id: 'tienda-inventada', ...shop, url: undefined }],
    });
  });

  it('splits a list on its commas and on "y", not inside brackets', () => {
    const skills = [{ label: 'Nube', value: 'AWS (S3, SQS), Git y Linux.' }];
    expect(build({ cv: { skills } }).profile.skills).toEqual([
      { label: 'Nube', names: ['AWS (S3, SQS)', 'Git', 'Linux'] },
    ]);
  });

  describe('what is not confirmed', () => {
    it('is kept as such and leaves every list of skills', () => {
      const { profile } = build({
        profile: { notConfirmed: ['Kafka'], strong: ['Java', 'KAFKA'] },
        cv: {
          skills: [
            { label: 'Backend', value: 'Java y Apache Kafka.' },
            { label: 'Mensajes', value: 'Kafka' },
          ],
          experience: [
            {
              ...sourcesWith().cv.experience[0]!,
              stack: 'Java, Kafka (básico)',
            },
          ],
        },
        cases: [{ ...shop, stack: ['Java', 'kafka'] }],
      });
      expect(profile.notConfirmed).toEqual(['Kafka']);
      expect(profile.strong).toEqual(['Java']);
      expect(profile.skills).toEqual([{ label: 'Backend', names: ['Java'] }]);
      expect(profile.experience[0]?.stack).toEqual(['Java']);
      expect(profile.cases[0]?.stack).toEqual(['Java']);
    });

    it('does not take away a similar name', () => {
      const skills = [
        { label: 'Todo', value: 'JavaScript, C#, React, Node.js' },
      ];
      const { profile } = build({
        profile: { notConfirmed: ['Java', 'C', 'React Native'] },
        cv: { skills },
      });
      expect(profile.skills[0]?.names).toEqual([
        'JavaScript',
        'C#',
        'React',
        'Node.js',
      ]);
    });

    it('does not take away a longer name that the profile confirms', () => {
      const { profile } = build({
        profile: { notConfirmed: ['Spring'], strong: ['Spring Boot'] },
        cv: { skills: [{ label: 'Backend', value: 'Spring Boot, Spring' }] },
      });
      expect(profile.skills[0]?.names).toEqual(['Spring Boot']);
    });
  });

  describe('what is planned', () => {
    it('stays as planned in its case and leaves its stack', () => {
      const { profile } = build({
        cases: [{ ...shop, stack: ['Java', 'redis'], planned: ['Redis'] }],
      });
      expect(profile.cases[0]).toMatchObject({
        stack: ['Java'],
        planned: ['Redis'],
      });
    });

    it('is not a skill of the CV either', () => {
      const skills = [{ label: 'Datos', value: 'PostgreSQL, Elasticsearch' }];
      expect(build({ cv: { skills } }).profile.skills).toEqual([
        { label: 'Datos', names: ['PostgreSQL'] },
      ]);
    });

    it('is a skill when the profile, a job or another case proves it', () => {
      const skills = [{ label: 'Todo', value: 'Docker, PostgreSQL, Redis' }];
      const planned = ['Docker', 'PostgreSQL', 'Redis'];
      const { profile } = build({
        cv: { skills },
        cases: [shop, { ...shop, name: 'Otro', stack: ['Java'], planned }],
      });
      expect(profile.skills[0]?.names).toEqual(planned);
    });
  });

  describe('the cases', () => {
    it('get an id from their name, and their address stays apart', () => {
      const { profile, caseUrls } = build({
        cases: [
          shop,
          { ...shop, name: '¡Gestión 2.0!', url: 'https://b.example/' },
        ],
      });
      expect(profile.cases.map(({ id }) => id)).toEqual([
        'tienda-inventada',
        'gestion-2-0',
      ]);
      expect(caseUrls).toEqual(
        new Map([
          ['tienda-inventada', shop.url],
          ['gestion-2-0', 'https://b.example/'],
        ]),
      );
      expect(serializeProfile(profile)).not.toMatch(/http|ana-perez|url/i);
    });

    it.each(['tienda inventada', '¿?'])(
      'cannot have a name without an id of its own, as "%s"',
      (name) => {
        const run = () => build({ cases: [shop, { ...shop, name }] });
        expect(run).toThrow(
          'portfolio.local.json: cases.1.name needs letters or numbers that no other case has',
        );
        expect(run).not.toThrow(name);
      },
    );
  });

  describe('contact data inside a text that is sent', () => {
    it.each([
      ['an email', 'ana@example.com'],
      ['a phone number', '+591 70000000'],
      ['a web address', 'https://example.com/ana'],
    ])('refuses %s in any of the files, without its value', (kind, value) => {
      const text = `Contacto: ${value}`;
      const job = sourcesWith().cv.experience[0]!;
      const cases: [string, Parameters<typeof build>[0]][] = [
        ['profile.local.json: limits.1', { profile: { limits: ['No', text] } }],
        [
          'cv.local.json: experience.0.bullets.0',
          { cv: { experience: [{ ...job, bullets: [text] }] } },
        ],
        [
          'portfolio.local.json: cases.0.decisions.0.quote',
          {
            cases: [
              { ...shop, decisions: [{ pattern: 'Outbox', quote: text }] },
            ],
          },
        ],
      ];
      for (const [field, changes] of cases) {
        const run = () => build(changes);
        expect(run).toThrow(`${field} has ${kind}`);
        expect(run).not.toThrow(value);
      }
    });

    it('refuses the address of a case written as a name', () => {
      const own = { ...shop, url: 'https://www.anaperez.io/' };
      expect(() =>
        build({ cases: [{ ...own, summary: 'Mira anaperez.io' }] }),
      ).toThrow('cases.0.summary has a web address');
    });
  });
});

describe('serializeProfile', () => {
  it('is the same whatever the order of the keys', () => {
    const { profile } = build();
    const reversed = reverseKeys(profile) as typeof profile;
    expect(Object.keys(reversed)).not.toEqual(Object.keys(profile));
    expect(serializeProfile(reversed)).toBe(serializeProfile(profile));
  });

  it('has the whole profile and changes with it', () => {
    const { profile } = build();
    expect(JSON.parse(serializeProfile(profile))).toEqual(profile);
    expect(serializeProfile({ ...profile, yearsOfExperience: 4 })).not.toBe(
      serializeProfile(profile),
    );
  });
});

function reverseKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reverseKeys);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .toReversed()
      .map(([key, item]) => [key, reverseKeys(item)]),
  );
}
