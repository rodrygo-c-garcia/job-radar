import { describe, expect, it } from 'vitest';
import {
  FROM_BOLIVIA,
  JOB_LEVELS,
  type JobReading,
  type JobRequirement,
  WORK_MODES,
  type Workplace,
} from './job-reading.js';
import { levelOf, scoreJob } from './match-score.js';

/** He knows Java, Spring Boot, Angular and PostgreSQL. C#/.NET is not confirmed. */
const profile = {
  yearsOfExperience: 3,
  isInHisCities: true,
  mayBeInHisCities: false,
  acceptsBolivia: false,
};

const java: JobRequirement = {
  text: 'Java',
  kind: 'technology',
  importance: 'required',
  isMain: true,
  status: 'met',
  evidence: 'Java en Empresa Inventada',
};
const springBoot: JobRequirement = {
  ...java,
  text: 'Spring Boot',
  isMain: false,
  evidence: 'Spring Boot en Empresa Inventada',
};
const postgres: JobRequirement = {
  ...springBoot,
  text: 'PostgreSQL',
  evidence: 'PostgreSQL en Tienda Inventada',
};
const angular: JobRequirement = {
  ...java,
  text: 'Angular',
  evidence: 'Angular en Tienda Inventada',
};
const dotNet: JobRequirement = {
  ...java,
  text: 'C# y .NET',
  status: 'missing',
  evidence: '',
};
const sqlServer: JobRequirement = {
  ...springBoot,
  text: 'SQL Server',
  status: 'partial',
  evidence: 'PostgreSQL, otra base de datos relacional',
};
const docker: JobRequirement = {
  ...springBoot,
  text: 'Docker',
  importance: 'desirable',
  evidence: 'Docker en Tienda Inventada',
};
const kubernetes: JobRequirement = {
  ...docker,
  text: 'Kubernetes',
  status: 'missing',
  evidence: '',
};
const degree: JobRequirement = {
  ...springBoot,
  text: 'Título en Ingeniería de Sistemas',
  kind: 'education',
  evidence: 'Ingeniería inventada, titulada',
};

/** A full match: 100 points without a brake. */
function reading(changes: Partial<JobReading> = {}): JobReading {
  return {
    requirements: [java, springBoot, postgres],
    role: 'backend',
    level: 'semi-senior',
    yearsRequired: null,
    isPaid: null,
    workplace: {
      mode: 'unknown',
      fromBolivia: 'unknown',
      evidence: '',
    },
    reason: 'Es un puesto de backend con lo que ya usa.',
    warnings: [],
    cvHighlights: ['Java y Spring Boot'],
    bestCase: 'tienda-inventada',
    ...changes,
  };
}

const resultOf = (changes: Partial<JobReading>) =>
  scoreJob(reading(changes), profile);

describe('reference cases', () => {
  it('recommends a semi senior Java backend job', () => {
    const result = resultOf({
      requirements: [java, springBoot, postgres, docker, kubernetes, degree],
      yearsRequired: 3,
    });
    expect(result).toEqual({
      score: 95,
      scoreBeforeBrakes: 95,
      level: 'apply',
      groups: [
        { name: 'technologies', points: 45, maximum: 45 },
        { name: 'experience', points: 25, maximum: 25 },
        { name: 'role', points: 15, maximum: 15 },
        { name: 'desirable', points: 5, maximum: 10 },
        { name: 'conditions', points: 5, maximum: 5 },
      ],
      brakes: [],
      rulesVersion: 3,
    });
  });

  it('holds a senior full stack job with Java and Angular at 60', () => {
    const result = resultOf({
      requirements: [java, angular, postgres, docker, kubernetes, degree],
      role: 'fullstack',
      level: 'senior',
      yearsRequired: 5,
    });
    expect(result).toEqual({
      score: 60,
      scoreBeforeBrakes: 85,
      level: 'try',
      groups: [
        { name: 'technologies', points: 45, maximum: 45 },
        { name: 'experience', points: 15, maximum: 25 },
        { name: 'role', points: 15, maximum: 15 },
        { name: 'desirable', points: 5, maximum: 10 },
        { name: 'conditions', points: 5, maximum: 5 },
      ],
      brakes: [{ name: 'above-his-experience', limit: 60 }],
      rulesVersion: 3,
    });
  });

  it('holds a full stack .NET and Angular job at 45', () => {
    const result = resultOf({
      requirements: [dotNet, angular, sqlServer, docker, degree],
      role: 'fullstack',
      yearsRequired: 3,
    });
    expect(result).toEqual({
      score: 45,
      scoreBeforeBrakes: 78,
      level: 'low',
      groups: [
        { name: 'technologies', points: 22.5, maximum: 45 },
        { name: 'experience', points: 25, maximum: 25 },
        { name: 'role', points: 15, maximum: 15 },
        { name: 'desirable', points: 10, maximum: 10 },
        { name: 'conditions', points: 5, maximum: 5 },
      ],
      brakes: [{ name: 'main-technology-missing', limit: 45 }],
      rulesVersion: 3,
    });
  });
});

describe('brakes', () => {
  it.each<[string, Partial<JobReading>, number, string[]]>([
    ['a full match', {}, 100, []],
    [
      'a missing main technology',
      { requirements: [angular, dotNet] },
      45,
      ['main-technology-missing'],
    ],
    [
      'a partial main technology',
      { requirements: [angular, { ...dotNet, status: 'partial' }] },
      87,
      [],
    ],
    [
      'a missing technology that is not the main one',
      { requirements: [java, { ...dotNet, isMain: false }] },
      74,
      [],
    ],
    [
      'a missing main condition that is not a technology',
      { requirements: [java, { ...degree, isMain: true, status: 'missing' }] },
      94,
      [],
    ],
    ['1 year short', { yearsRequired: 4 }, 93, []],
    ['2 years short', { yearsRequired: 5 }, 60, ['above-his-experience']],
    [
      'a senior without years',
      { level: 'senior' },
      60,
      ['above-his-experience'],
    ],
    ['a lead without years', { level: 'lead' }, 60, ['above-his-experience']],
    [
      'a senior with the years he has',
      { level: 'senior', yearsRequired: 3 },
      100,
      [],
    ],
    ['no technologies', { requirements: [degree] }, 70, ['no-technologies']],
    ['only a desirable technology', { requirements: [docker] }, 100, []],
  ])('%s', (_, changes, score, brakes) => {
    const result = resultOf(changes);
    expect(result.score).toBe(score);
    expect(result.brakes.map(({ name }) => name)).toEqual(brakes);
  });

  it.each([
    { isPaid: true, score: 100, level: 'apply', brakes: [] },
    {
      isPaid: false,
      score: 45,
      level: 'low',
      brakes: [{ name: 'unpaid-internship', limit: 45 }],
    },
    {
      isPaid: null,
      score: 45,
      level: 'low',
      brakes: [{ name: 'internship-pay-unknown', limit: 45 }],
    },
  ])('an internship with isPaid $isPaid', ({ isPaid, ...expected }) => {
    expect(resultOf({ level: 'intern', isPaid })).toMatchObject(expected);
  });

  it.each(JOB_LEVELS.filter((level) => level !== 'intern'))(
    'ignores the pay of the level %s',
    (level) => {
      const paid = resultOf({ level, isPaid: true });
      expect(resultOf({ level, isPaid: false })).toEqual(paid);
      expect(resultOf({ level, isPaid: null })).toEqual(paid);
    },
  );

  it('uses the lowest brake and tells every one that acted, lowest first', () => {
    const result = resultOf({
      requirements: [angular, dotNet],
      level: 'senior',
      yearsRequired: 5,
    });
    expect(result.score).toBe(45);
    expect(result.brakes).toEqual([
      { name: 'main-technology-missing', limit: 45 },
      { name: 'above-his-experience', limit: 60 },
    ]);
  });

  it('does not raise a score, nor tell a brake that did not lower it', () => {
    const result = resultOf({ requirements: [dotNet], role: 'other' });
    expect(result).toMatchObject({
      score: 29,
      scoreBeforeBrakes: 29,
      level: 'low',
      brakes: [],
    });
  });
});

describe('how and from where it can be done', () => {
  const AWAY = [{ name: 'not-from-here', limit: 45 }];
  const at = (
    mode: Workplace['mode'],
    fromBolivia: Workplace['fromBolivia'],
    where: {
      isInHisCities?: boolean;
      mayBeInHisCities?: boolean;
      acceptsBolivia?: boolean;
    } = {},
  ) =>
    scoreJob(
      reading({ workplace: { mode, fromBolivia, evidence: 'Su texto' } }),
      { ...profile, isInHisCities: false, ...where },
    );

  it.each([
    ['remote', 'no'],
    ['unknown', 'no'],
    ['hybrid', 'unknown'],
    ['hybrid', 'yes'],
    ['on-site', 'yes'],
    ['on-site', 'no'],
  ] as const)('holds at 45 one out of his cities: %s, %s', (mode, from) => {
    expect(at(mode, from)).toMatchObject({
      score: 45,
      scoreBeforeBrakes: 100,
      level: 'low',
      brakes: AWAY,
    });
  });

  it.each([
    ['remote', 'yes'],
    ['remote', 'unknown'],
    ['unknown', 'yes'],
    ['unknown', 'unknown'],
  ] as const)('is never a limit in doubt: %s, %s', (mode, from) => {
    expect(at(mode, from)).toMatchObject({ score: 100, brakes: [] });
  });

  it('never limits one in his cities, whatever the reading says', () => {
    for (const mode of WORK_MODES) {
      for (const from of FROM_BOLIVIA) {
        expect(at(mode, from, { isInHisCities: true })).toMatchObject({
          score: 100,
          brakes: [],
        });
      }
    }
  });

  it('does not limit an office that may be in his cities', () => {
    for (const mode of ['hybrid', 'on-site'] as const) {
      for (const from of FROM_BOLIVIA) {
        expect(at(mode, from, { mayBeInHisCities: true })).toMatchObject({
          score: 100,
          brakes: [],
        });
      }
    }
  });

  it.each(['remote', 'unknown'] as const)(
    'limits a %s one that cannot be done from Bolivia, whatever city it names',
    (mode) => {
      expect(at(mode, 'no', { mayBeInHisCities: true })).toMatchObject({
        score: 45,
        brakes: AWAY,
      });
    },
  );

  it.each(['remote', 'unknown'] as const)(
    'believes the source that accepts Bolivia, and not a %s one that says no',
    (mode) => {
      expect(at(mode, 'no', { acceptsBolivia: true })).toMatchObject({
        score: 100,
        brakes: [],
      });
    },
  );

  it.each(['hybrid', 'on-site'] as const)(
    'limits a %s one out of his cities, also when the source accepts Bolivia',
    (mode) => {
      for (const from of FROM_BOLIVIA) {
        expect(at(mode, from, { acceptsBolivia: true })).toMatchObject({
          score: 45,
          brakes: AWAY,
        });
      }
    },
  );

  it('leaves the score of a reading made before it was asked', () => {
    const old = reading({ workplace: null });
    for (const isInHisCities of [true, false]) {
      expect(scoreJob(old, { ...profile, isInHisCities })).toEqual(
        resultOf({}),
      );
    }
  });

  it('goes before the others with the same limit', () => {
    const { brakes } = scoreJob(
      reading({
        requirements: [java, dotNet, angular],
        workplace: { mode: 'on-site', fromBolivia: 'yes', evidence: 'Texto' },
      }),
      { ...profile, isInHisCities: false },
    );
    expect(brakes.map(({ name }) => name)).toEqual([
      'not-from-here',
      'main-technology-missing',
    ]);
  });
});

describe('jobs that say little', () => {
  it('holds a job that says only its role at 70', () => {
    expect(resultOf({ requirements: [], level: 'unknown' })).toEqual({
      score: 70,
      scoreBeforeBrakes: 100,
      level: 'try',
      groups: [{ name: 'role', points: 15, maximum: 15 }],
      brakes: [{ name: 'no-technologies', limit: 70 }],
      rulesVersion: 3,
    });
  });

  it('gives 0 to a job with nothing at all', () => {
    const nothing = {
      requirements: [],
      level: 'unknown',
      role: 'other',
    } as const;
    expect(resultOf({ ...nothing, requirements: [] })).toEqual({
      score: 0,
      scoreBeforeBrakes: 0,
      level: 'low',
      groups: [{ name: 'role', points: 0, maximum: 15 }],
      brakes: [],
      rulesVersion: 3,
    });
  });
});

describe('scoreJob', () => {
  it('does not use the texts, the highlights nor the best case', () => {
    const texts = {
      reason: 'Otra razón.',
      warnings: ['Pide viajar'],
      cvHighlights: [],
      bestCase: null,
    };
    expect(resultOf(texts)).toEqual(resultOf({}));
  });

  it('gives the same result for the same reading, and does not change it', () => {
    const job = reading({ requirements: [dotNet, angular], yearsRequired: 5 });
    const copy = structuredClone(job);
    expect(scoreJob(job, profile)).toEqual(scoreJob(job, profile));
    expect(job).toEqual(copy);
  });
});

describe('levelOf', () => {
  it.each([
    [100, 'apply'],
    [75, 'apply'],
    [74, 'try'],
    [50, 'try'],
    [49, 'low'],
    [0, 'low'],
  ])('%d is %s', (score, level) => {
    expect(levelOf(score)).toBe(level);
  });
});
