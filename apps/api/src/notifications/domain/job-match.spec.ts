import { describe, expect, it } from 'vitest';
import {
  type AlertLevel,
  type JobMatch,
  type MatchedRequirement,
  toAlertedMatch,
} from './job-match.js';

const requirement = (
  text: string,
  changes: Partial<MatchedRequirement> = {},
): MatchedRequirement => ({
  text,
  kind: 'technology',
  importance: 'required',
  isMain: false,
  status: 'met',
  ...changes,
});

const DESIRABLE = { importance: 'desirable' } as const;
const MISSING = { status: 'missing' } as const;
const PARTIAL = { status: 'partial' } as const;

type AlertedLevel = JobMatch & { level: AlertLevel };

function alerted(changes: Partial<AlertedLevel> = {}, city = 'La Paz') {
  return toAlertedMatch(
    {
      score: 60,
      level: 'try',
      brakes: [],
      requirements: [],
      jobLevel: 'unknown',
      yearsRequired: null,
      yearsOfExperience: 3,
      reason: 'Tenés lo principal.',
      warnings: [],
      workplace: null,
      ...changes,
    },
    city,
  );
}

const met = (...requirements: MatchedRequirement[]) =>
  alerted({ requirements }).met;
const missing = (...requirements: MatchedRequirement[]) =>
  alerted({ requirements }).missing.map(
    ({ text, isDesirable }) => text + (isDesirable ? ' (deseable)' : ''),
  );

describe('toAlertedMatch', () => {
  it('has the score, the level and the reason', () => {
    expect(alerted()).toEqual({
      score: 60,
      level: 'try',
      met: [],
      missing: [],
      brakes: [],
      warnings: [],
      reason: 'Tenés lo principal.',
    });
  });

  describe('what he meets', () => {
    it('has the main ones first, then the required ones, up to 5', () => {
      expect(
        met(
          requirement('Docker', DESIRABLE),
          requirement('Git'),
          requirement('Kafka', MISSING),
          requirement('MySQL', PARTIAL),
          requirement('SQL'),
          requirement('Java', { isMain: true }),
          requirement('Linux'),
          requirement('Maven'),
        ),
      ).toEqual(['Java', 'Git', 'SQL', 'Linux', 'Maven']);
    });

    it('leaves out the studies and languages when there are technologies', () => {
      const degree = requirement('Licenciatura', { kind: 'education' });
      const english = requirement('Inglés', { kind: 'language' });
      const banking = requirement('Banca', { kind: 'other' });
      expect(
        met(degree, english, banking, requirement('Java', DESIRABLE)),
      ).toEqual(['Banca', 'Java']);
      expect(met(degree, english)).toEqual(['Licenciatura', 'Inglés']);
      expect(met(degree, requirement('Java', MISSING))).toEqual([
        'Licenciatura',
      ]);
    });
  });

  it('has up to 4 things missing or partial, the required ones first', () => {
    expect(
      missing(
        requirement('Supabase', { ...MISSING, ...DESIRABLE }),
        requirement('MySQL', PARTIAL),
        requirement('Java'),
        requirement('Inglés', { ...MISSING, kind: 'language' }),
        requirement('Redis', { ...PARTIAL, ...DESIRABLE }),
        requirement('Kafka', MISSING),
      ),
    ).toEqual(['Inglés', 'Kafka', 'MySQL', 'Supabase (deseable)']);
  });

  it('leaves out a requirement without text', () => {
    expect(met(requirement(' '))).toEqual([]);
    expect(missing(requirement('', MISSING))).toEqual([]);
  });

  it('has at most 2 warnings, without the empty ones', () => {
    const warnings = [' ', 'Hay turnos', 'Pide viajar', 'Es en otra ciudad'];
    expect(alerted({ warnings }).warnings).toEqual([
      'Hay turnos',
      'Pide viajar',
    ]);
  });

  describe('the brakes', () => {
    const above = (changes: Partial<AlertedLevel>) =>
      alerted({ brakes: ['above-his-experience'], ...changes }).brakes;

    it.each([
      [5, 3, 'Piden 5 años y tenés 3'],
      [3.5, 1, 'Piden 3,5 años y tenés 1'],
      [2, 0, 'Piden 2 años y todavía no tenés experiencia'],
    ])('say the years: %d and %d', (yearsRequired, yearsOfExperience, text) => {
      expect(above({ yearsRequired, yearsOfExperience })).toEqual([text]);
    });

    it('say the level when the job has no years', () => {
      expect(above({ jobLevel: 'senior' })).toEqual([
        'Piden nivel senior y tenés 3 años de experiencia',
      ]);
      expect(above({ jobLevel: 'lead', yearsOfExperience: 1 })).toEqual([
        'Piden experiencia como líder y tenés 1 año de experiencia',
      ]);
    });

    it.each([
      ['main-technology-missing', 'Te falta la tecnología principal'],
      ['unpaid-internship', 'Es una pasantía no remunerada'],
      ['internship-pay-unknown', 'Es una pasantía y no dice si es remunerada'],
      ['no-technologies', 'El aviso no nombra ninguna tecnología'],
    ] as const)('say %s in words', (name, text) => {
      expect(alerted({ brakes: [name] }).brakes).toEqual([text]);
    });

    it.each([
      ['remote', 'no', 'Ciudad de México', 'No se puede hacer desde Bolivia'],
      ['unknown', 'no', '', 'No se puede hacer desde Bolivia'],
      ['hybrid', 'yes', 'La Paz', 'Pide ir a la oficina en La Paz'],
      ['on-site', 'unknown', 'La Paz', 'Pide ir a la oficina en La Paz'],
      // True wherever the office is.
      ['on-site', 'no', 'Bogotá', 'Pide ir a la oficina en Bogotá'],
      ['hybrid', 'unknown', '', 'Pide ir a la oficina'],
      ['hybrid', 'unknown', 'Remoto', 'Pide ir a la oficina'],
    ] as const)(
      'say the place: %s, %s, "%s"',
      (mode, fromBolivia, city, text) => {
        expect(
          alerted(
            { brakes: ['not-from-here'], workplace: { mode, fromBolivia } },
            city,
          ).brakes,
        ).toEqual([text]);
      },
    );

    it('are all there, in the same order', () => {
      expect(
        alerted({
          brakes: ['above-his-experience', 'no-technologies'],
          yearsRequired: 5,
        }).brakes,
      ).toEqual([
        'Piden 5 años y tenés 3',
        'El aviso no nombra ninguna tecnología',
      ]);
    });
  });
});
