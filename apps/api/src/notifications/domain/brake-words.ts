import { awayInWords, type MatchWorkplace } from './workplace-words.js';

/** What can stop a score from being higher, as the analysis names it. */
export type MatchBrake =
  | 'not-from-here'
  | 'main-technology-missing'
  | 'unpaid-internship'
  | 'internship-pay-unknown'
  | 'above-his-experience'
  | 'no-technologies';

interface ComparedExperience {
  /** The one of the job. */
  jobLevel: string;
  /** Null when the job does not say it. */
  yearsRequired: number | null;
  yearsOfExperience: number;
}

export interface BrakedJob extends ComparedExperience {
  /** Null when the analysis does not say it. */
  workplace: MatchWorkplace | null;
}

/** Why a brake acted, short and in Spanish. */
export function brakeInWords(
  brake: MatchBrake,
  job: BrakedJob,
  city: string,
): string {
  switch (brake) {
    case 'not-from-here':
      return awayInWords(city, job.workplace);
    case 'main-technology-missing':
      return 'Te falta la tecnología principal';
    case 'unpaid-internship':
      return 'Es una pasantía no remunerada';
    case 'internship-pay-unknown':
      return 'Es una pasantía y no dice si es remunerada';
    case 'above-his-experience':
      return experienceInWords(job);
    case 'no-technologies':
      return 'El aviso no nombra ninguna tecnología';
  }
}

function experienceInWords({
  jobLevel,
  yearsRequired,
  yearsOfExperience,
}: ComparedExperience): string {
  const has = yearsOfExperience > 0;
  if (yearsRequired !== null) {
    const own = has
      ? `tenés ${decimal(yearsOfExperience)}`
      : 'todavía no tenés experiencia';
    return `Piden ${inYears(yearsRequired)} y ${own}`;
  }
  const asked = jobLevel === 'lead' ? 'experiencia como líder' : 'nivel senior';
  const own = has
    ? `tenés ${inYears(yearsOfExperience)} de experiencia`
    : 'todavía no tenés experiencia';
  return `Piden ${asked} y ${own}`;
}

function inYears(years: number): string {
  return `${decimal(years)} ${years === 1 ? 'año' : 'años'}`;
}

/** 2.5 is "2,5" in Spanish. */
function decimal(value: number): string {
  return String(Number(value.toFixed(1))).replace('.', ',');
}
