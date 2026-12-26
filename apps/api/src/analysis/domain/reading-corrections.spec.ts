import { describe, expect, it } from 'vitest';
import {
  buildCandidateProfile,
  type CandidateProfile,
  type ProfileSources,
} from './candidate-profile.js';
import type { JobReading, JobRequirement } from './job-reading.js';
import { correctReading } from './reading-corrections.js';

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
      notConfirmed: ['C#/.NET', 'AWS (S3, SQS)', 'React Native', 'Power BI'],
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

  describe('a technology that is not confirmed or only planned', () => {
    it.each(['met', 'partial'] as const)('is never %s', (status) => {
      expect(correctOne({ text: 'C#', status })).toEqual({
        requirement: { ...java, text: 'C#', status: 'missing', evidence: '' },
        corrections: { ...NONE, notConfirmed: 1 },
      });
    });

    it.each([
      '.NET',
      'ASP.NET Core',
      'C# y .NET',
      'Amazon S3',
      'Experiencia de 2 años en C#',
      'Conocimientos de AWS',
      'Conocimientos de PowerBI',
      'Dominio de React Native',
      'Manejo de Redis',
      'Java y AWS',
      'Java/C#',
      // No confirmed alternative.
      'C# o .NET',
      'C# o similares',
      'AWS, Azure o GCP',
    ])('is missing when the job says "%s"', (text) => {
      const { requirement, corrections } = correctOne({ text });
      expect(requirement?.status).toBe('missing');
      expect(corrections).toEqual({ ...NONE, notConfirmed: 1 });
    });

    it.each([
      'Java o C#',
      'C# o Java',
      'C# or Java',
      'C# y/o Java',
      'C#, Python o Java',
      'Experiencia en C# o en Java',
      'AWS o Docker',
      '.NET o Angular',
      'Redis u PostgreSQL',
    ])('does not matter with a confirmed alternative: "%s"', (text) => {
      expect(correctOne({ text })).toEqual({
        requirement: { ...java, text },
        corrections: NONE,
      });
    });

    it.each(['React', 'Buen manejo de React', 'JavaScript', 'MySQL'])(
      'is not a similar name: "%s"',
      (text) => {
        expect(correctOne({ text }).corrections).toEqual(NONE);
      },
    );

    it('is not a longer name that the profile confirms', () => {
      const profile = profileWith({ notConfirmed: ['Spring'] });
      const statusOf = (text: string) =>
        correctOne({ text }, profile).requirement?.status;
      expect(statusOf('Conocimientos de Spring Boot')).toBe('met');
      expect(statusOf('Conocimientos de SpringBoot')).toBe('met');
      expect(statusOf('Conocimientos de Spring')).toBe('missing');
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
      expect(correctOne({ text, kind: 'education' }).corrections).toEqual(NONE);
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
    ] as const)('is missing, not %s', (status, evidence) => {
      expect(
        correctOne({ kind: 'education', text: 'Título', status, evidence }),
      ).toEqual({
        requirement: {
          ...java,
          kind: 'education',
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

  it('counts every correction', () => {
    const { corrections } = correctReading(
      readingWith({
        requirements: [
          java,
          { ...java, text: 'AWS' },
          { ...java, text: 'Redis' },
          { ...java, evidence: '' },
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
    });
  });
});
