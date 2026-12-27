import { describe, expect, it } from 'vitest';
import {
  buildCandidateProfile,
  type CandidateProfile,
  type ProfileSources,
} from './candidate-profile.js';
import type { JobReading, JobRequirement, Workplace } from './job-reading.js';
import type { OpeningContent } from './opening-content.js';
import { correctReading as correct } from './reading-corrections.js';

const posting: OpeningContent = {
  title: 'Backend Developer - Remote (LATAM)',
  company: 'Empresa Inventada',
  location: 'Ciudad Inventada, México',
  remote: true,
  description:
    'Trabajo 100% remoto.\nCandidates must reside in Mexico; no exceptions.',
};

const correctReading = (reading: JobReading, profile: CandidateProfile) =>
  correct(reading, profile, posting);

function profileWith(
  profile: Partial<ProfileSources['profile']> = {},
  planned = ['Redis'],
): CandidateProfile {
  return buildCandidateProfile({
    profile: {
      target: 'Backend semi senior',
      yearsOfExperience: 3,
      degree: 'Ingeniería inventada, titulada',
      cities: ['Santa Cruz'],
      modalities: ['Remoto'],
      strong: ['Java', 'Spring Boot'],
      domain: [],
      alsoUsed: ['React'],
      familiarOnly: [],
      notConfirmed: [
        'C#/.NET',
        'AWS (S3, SQS)',
        'React Native',
        'Power BI',
        'SQL Server',
      ],
      limits: [],
      languages: { spanish: 'Nativo', english: 'B1' },
      ...profile,
    },
    cv: {
      experience: [
        {
          role: 'Desarrolladora',
          company: 'Empresa Inventada',
          dates: '2021 - 2024',
          stack: 'PostgreSQL',
          bullets: [],
        },
      ],
      education: [],
      skills: [{ label: 'Herramientas', value: 'Docker' }],
    },
    portfolio: {
      cases: [
        {
          name: 'Tienda Inventada',
          year: '2024',
          url: 'https://tienda.example/',
          status: 'En producción',
          role: 'Backend',
          stack: ['Angular'],
          planned,
          summary: 'Una tienda.',
          problem: 'Vender en línea.',
          decisions: [],
          testing: null,
          contribution: [],
          outcome: 'Funciona.',
          lessons: 'Medir antes.',
        },
      ],
    },
  }).profile;
}

const java: JobRequirement = {
  text: 'Java',
  kind: 'technology',
  importance: 'required',
  isMain: true,
  status: 'met',
  evidence: 'Usaste Java en Empresa Inventada',
};

function readingWith(changes: Partial<JobReading> = {}): JobReading {
  return {
    requirements: [java],
    role: 'backend',
    level: 'semi-senior',
    yearsRequired: 3,
    isPaid: null,
    workplace: {
      mode: 'unknown',
      fromBolivia: 'unknown',
      evidence: '',
    },
    reason: 'Es lo que ya hacés.',
    warnings: ['Es presencial.'],
    cvHighlights: ['Java'],
    bestCase: 'tienda-inventada',
    ...changes,
  };
}

const NONE = {
  notConfirmed: 0,
  withoutEvidence: 0,
  unknownCase: 0,
  impossibleYears: 0,
  contradictoryText: 0,
  unprovenPlace: 0,
  mainTechnology: 0,
};

/** Corrects one requirement for a technology with that text. */
function correctOne(
  changes: Partial<JobRequirement>,
  profile = profileWith(),
): { requirement: JobRequirement | undefined; corrections: typeof NONE } {
  const { reading, corrections } = correctReading(
    readingWith({ requirements: [{ ...java, ...changes }] }),
    profile,
  );
  return { requirement: reading.requirements[0], corrections };
}

describe('correctReading', () => {
  it('leaves a reading that the profile does not contradict', () => {
    const reading = readingWith();
    expect(correctReading(reading, profileWith())).toEqual({
      reading,
      corrections: NONE,
    });
  });

  it('does not change the reading that it gets', () => {
    const reading = readingWith({
      requirements: [{ ...java, text: 'AWS' }],
      yearsRequired: 99,
      bestCase: 'otro',
    });
    const copy = structuredClone(reading);
    correctReading(reading, profileWith());
    expect(reading).toEqual(copy);
  });

  it('takes as main the required technology that the title names', () => {
    const { reading, corrections } = correct(
      readingWith({ requirements: [{ ...java, isMain: false }] }),
      profileWith(),
      { ...posting, title: 'Desarrollador Java' },
    );
    expect(reading.requirements).toEqual([java]);
    expect(corrections).toEqual({ ...NONE, mainTechnology: 1 });
  });

  describe('a technology that is not confirmed or only planned', () => {
    it.each(['met', 'partial'] as const)('is never %s', (status) => {
      expect(correctOne({ text: 'C#', status })).toEqual({
        requirement: { ...java, text: 'C#', status: 'missing', evidence: '' },
        corrections: { ...NONE, notConfirmed: 1 },
      });
    });

    /** What stays of a requirement that the AI takes as met. */
    const statusOf = (text: string, profile = profileWith()) =>
      correctOne({ text }, profile).requirement?.status;

    it.each([
      '.NET',
      'ASP.NET Core',
      'C# y .NET',
      'C#/.NET',
      'C# o .NET',
      'C# (avanzado)',
      'C#, .NET, etc.',
      'C# 8 o superior',
      'Al menos uno: C#, AWS',
      'AWS (S3, SQS)',
      'Amazon S3',
      'Experiencia de 2 o más años en C#',
      'Conocimientos de AWS',
      'Conocimientos de PowerBI',
      'Dominio de React Native',
      'Manejo de Redis',
      '.NetCore',
      '.NET8',
      'C Sharp',
      'Conocimientos de C-Sharp',
      'MSSQL',
    ])('is missing when the job asks only for it: "%s"', (text) => {
      const { requirement, corrections } = correctOne({ text });
      expect(requirement).toMatchObject({ status: 'missing', evidence: '' });
      expect(corrections).toEqual({ ...NONE, notConfirmed: 1 });
    });

    it.each([
      'Java y AWS',
      'Java con AWS',
      'Java/C#',
      'Java, C# y .NET',
      'Java 8 o superior con AWS',
      'Java o Kotlin y AWS',
      'C# y bases de datos relacionales',
    ])('leaves at most partial what asks for more: "%s"', (text) => {
      expect(correctOne({ text })).toEqual({
        requirement: { ...java, text, status: 'partial' },
        corrections: { ...NONE, notConfirmed: 1 },
      });
      const already = { ...java, text, status: 'partial' } as const;
      expect(correctOne(already)).toEqual({
        requirement: already,
        corrections: NONE,
      });
    });

    it.each([
      'Java o C#',
      'Java ó C#',
      'C# o Java',
      'C# or Java',
      'C# y/o Java',
      'C#, Python o Java',
      'Experiencia en C# o en Java',
      'AWS o Docker',
      '.NET o Angular',
      'Redis u PostgreSQL',
      'Java (o C#)',
      'C# (o Java)',
      'Java/C# o similar',
      'C# o cualquier lenguaje orientado a objetos',
      'Lenguajes orientados a objetos (Java, C#, etc.)',
      'Al menos uno: Java, C#, Python',
      'Bases de datos SQL (PostgreSQL, MySQL, SQL Server)',
      '.NET Core, Angular u otras herramientas equivalentes',
      'C# o buen manejo de JS',
    ])('does not matter in alternatives and examples: "%s"', (text) => {
      expect(correctOne({ text })).toEqual({
        requirement: { ...java, text },
        corrections: NONE,
      });
    });

    it('does not take the ordinary words of a planned phrase', () => {
      const profile = profileWith({}, [
        'Autenticación con Google',
        'Búsqueda con Elasticsearch',
      ]);
      expect(statusOf('Autenticación JWT', profile)).toBe('met');
      expect(statusOf('Algoritmos de búsqueda', profile)).toBe('met');
      expect(statusOf('Elasticsearch', profile)).toBe('missing');
      expect(statusOf('Autenticación con Google', profile)).toBe('missing');
    });

    it('does not take a confirmed technology with a planned version', () => {
      const profile = profileWith({}, ['React 20', 'React Native']);
      expect(statusOf('React', profile)).toBe('met');
      expect(statusOf('React 20', profile)).toBe('met');
      expect(statusOf('React Native', profile)).toBe('missing');
    });

    it.each(['React', 'Buen manejo de React', 'JavaScript', 'MySQL'])(
      'is not a similar name: "%s"',
      (text) => {
        expect(correctOne({ text }).corrections).toEqual(NONE);
      },
    );

    it('is not a longer name that the profile confirms', () => {
      const profile = profileWith({ notConfirmed: ['Spring'] });
      expect(statusOf('Conocimientos de Spring Boot', profile)).toBe('met');
      expect(statusOf('Conocimientos de SpringBoot', profile)).toBe('met');
      expect(statusOf('Conocimientos de Spring', profile)).toBe('missing');
    });

    it('is confirmed when it is planned in a case but done elsewhere', () => {
      const profile = profileWith({}, ['PostgreSQL']);
      const { requirement } = correctOne(
        { text: 'Conocimientos de PostgreSQL' },
        profile,
      );
      expect(requirement?.status).toBe('met');
    });

    it('is not looked for in what is not a technology', () => {
      const text = 'Título o certificado de AWS';
      expect(
        correctOne({ text, kind: 'education', isMain: false }).corrections,
      ).toEqual(NONE);
    });

    it('is not a correction when it was already missing', () => {
      expect(
        correctOne({ text: 'C#', status: 'missing', evidence: '' }).corrections,
      ).toEqual(NONE);
    });
  });

  describe('what has no evidence', () => {
    it.each([
      ['met', ''],
      ['partial', ' \n'],
      ['met', '-'],
      ['met', '...'],
      ['met', 'Ninguna.'],
      ['partial', 'No'],
      ['met', 'N/A'],
    ] as const)('is missing, not %s', (status, evidence) => {
      expect(
        correctOne({
          kind: 'education',
          isMain: false,
          text: 'Título',
          status,
          evidence,
        }),
      ).toEqual({
        requirement: {
          ...java,
          kind: 'education',
          isMain: false,
          text: 'Título',
          status: 'missing',
          evidence: '',
        },
        corrections: { ...NONE, withoutEvidence: 1 },
      });
    });

    it('is counted once when it is not confirmed either', () => {
      expect(correctOne({ text: 'C#', evidence: '' }).corrections).toEqual({
        ...NONE,
        notConfirmed: 1,
      });
    });
  });

  it('empties the evidence of what is missing', () => {
    const { requirement } = correctOne({
      status: 'missing',
      evidence: 'No lo usaste',
    });
    expect(requirement).toMatchObject({ status: 'missing', evidence: '' });
  });

  it.each([
    ['tienda-inventada', 'tienda-inventada', 0],
    ['Tienda Inventada', null, 1],
    ['', null, 1],
    [null, null, 0],
  ])('takes the best case "%s" as %s', (bestCase, expected, unknownCase) => {
    const result = correctReading(readingWith({ bestCase }), profileWith());
    expect(result.reading.bestCase).toBe(expected);
    expect(result.corrections).toEqual({ ...NONE, unknownCase });
  });

  it.each([
    [0, 0, 0],
    [50, 50, 0],
    [1.5, 1.5, 0],
    [-1, null, 1],
    [51, null, 1],
    [null, null, 0],
  ])('takes %s years as %s', (yearsRequired, expected, impossibleYears) => {
    const result = correctReading(
      readingWith({ yearsRequired }),
      profileWith(),
    );
    expect(result.reading.yearsRequired).toBe(expected);
    expect(result.corrections).toEqual({ ...NONE, impossibleYears });
  });

  describe('what it tells the candidate', () => {
    const angular = { ...java, text: '.NET Core o Angular' };
    const net: JobRequirement = {
      ...java,
      text: 'C# y .NET Core',
      status: 'missing',
      evidence: '',
    };

    it.each([
      ['Tenés Angular, pero piden SQL Server.', [angular], ''],
      ['Tenés Angular, pero te falta .NET Core.', [angular], ''],
      ['Tenés Java y Angular.', [angular], 'Tenés Java y Angular.'],
      [
        'Tenés Java, pero te falta .NET.',
        [java, net],
        'Tenés Java, pero te falta .NET.',
      ],
      ['Piden .NET y SQL Server.', [net], ''],
      ['Piden Kubernetes.', [java], 'Piden Kubernetes.'],
    ])(
      'takes the reason "%s" as told by the requirements',
      (reason, requirements, expected) => {
        const result = correctReading(
          readingWith({ reason, requirements }),
          profileWith(),
        );
        expect(result.reading.reason).toBe(expected);
        expect(result.corrections).toEqual({
          ...NONE,
          contradictoryText: expected ? 0 : 1,
        });
      },
    );

    it('also takes away the warnings, and what he should highlight', () => {
      const { reading, corrections } = correctReading(
        readingWith({
          requirements: [net],
          warnings: ['Piden AWS todos los días.', 'Es presencial.', 'Usan C#.'],
          cvHighlights: ['Java en Empresa Inventada', 'C# en proyectos'],
        }),
        profileWith(),
      );
      expect(reading.warnings).toEqual(['Es presencial.', 'Usan C#.']);
      expect(reading.cvHighlights).toEqual(['Java en Empresa Inventada']);
      expect(corrections).toEqual({ ...NONE, contradictoryText: 2 });
    });
  });

  describe('where he lives, which the profile does not say', () => {
    const correctedReason = (reason: string) =>
      correctReading(readingWith({ reason }), profileWith());

    it.each([
      'Cumplís con Java. Además, residís en Santa Cruz, donde se ubica el puesto.',
      'Es en Santa Cruz, donde vivís.',
      'Encaja bien al residir en Cochabamba.',
      'El puesto está en tu ciudad.',
      'Resides en Bolivia, como piden.',
    ])('is not shown: "%s"', (reason) => {
      const { reading, corrections } = correctedReason(reason);
      expect(reading.reason).toBe('');
      expect(corrections).toEqual({ ...NONE, contradictoryText: 1 });
    });

    it.each([
      'El puesto es en Santa Cruz, una de las ciudades donde buscás.',
      'Exige residir en Colombia.',
      'Piden que vivas en La Paz.',
      'Si no vivís en La Paz, tendrías que mudarte.',
      'Podés trabajar desde tu ciudad.',
      'Usaste Java en proyectos que siguen vivos.',
    ])('is not what a posting asks for: "%s"', (reason) => {
      const { reading, corrections } = correctedReason(reason);
      expect(reading.reason).toBe(reason);
      expect(corrections).toEqual(NONE);
    });

    it('leaves out only the warning that says it', () => {
      const { reading } = correctReading(
        readingWith({ warnings: ['Vivís en Santa Cruz.', 'Es presencial.'] }),
        profileWith(),
      );
      expect(reading.warnings).toEqual(['Es presencial.']);
    });
  });

  describe('how and from where it can be done', () => {
    const UNKNOWN = { mode: 'unknown', fromBolivia: 'unknown', evidence: '' };
    const correctPlace = (workplace: Workplace | null) =>
      correctReading(readingWith({ workplace }), profileWith());

    it.each([
      'must reside in Mexico',
      'MUST RESIDE IN MÉXICO.',
      '"100% remoto"',
      // From the title and from the place.
      'Remote (LATAM)',
      'Ciudad Inventada, Mexico',
      // Two places of the posting.
      'Trabajo 100% remoto ... must reside in Mexico',
      '100% remoto… LATAM',
    ])('stays with the words of the posting: %s', (evidence) => {
      const workplace: Workplace = {
        mode: 'remote',
        fromBolivia: 'no',
        evidence,
      };
      const { reading, corrections } = correctPlace(workplace);
      expect(reading.workplace).toEqual(workplace);
      expect(corrections).toEqual(NONE);
    });

    it.each([
      '',
      ' ... ',
      'No',
      'N/A',
      'must reside in Colombia',
      // One of the two is invented.
      '100% remoto ... only in Colombia',
      // Only a part of a word.
      'must reside in Mex',
      'remote: true',
      // Who publishes it is not where it is done.
      'Empresa Inventada',
    ])('is unknown without them: "%s"', (evidence) => {
      const { reading, corrections } = correctPlace({
        mode: 'remote',
        fromBolivia: 'no',
        evidence,
      });
      expect(reading.workplace).toEqual(UNKNOWN);
      expect(corrections).toEqual({ ...NONE, unprovenPlace: 1 });
    });

    it('has no evidence when it says nothing, which is no correction', () => {
      const { reading, corrections } = correctPlace({
        mode: 'unknown',
        fromBolivia: 'unknown',
        evidence: 'No lo dice',
      });
      expect(reading.workplace).toEqual(UNKNOWN);
      expect(corrections).toEqual(NONE);
    });

    it('stays unasked in a reading made before', () => {
      expect(correctPlace(null).reading.workplace).toBeNull();
    });
  });

  it('counts every correction', () => {
    const { corrections } = correctReading(
      readingWith({
        requirements: [
          java,
          { ...java, text: 'AWS' },
          { ...java, text: 'Redis' },
          { ...java, evidence: '' },
          { ...java, importance: 'desirable' },
        ],
        yearsRequired: 2024,
        bestCase: 'otro',
      }),
      profileWith(),
    );
    expect(corrections).toEqual({
      notConfirmed: 2,
      withoutEvidence: 1,
      unknownCase: 1,
      impossibleYears: 1,
      contradictoryText: 0,
      unprovenPlace: 0,
      mainTechnology: 1,
    });
  });
});
