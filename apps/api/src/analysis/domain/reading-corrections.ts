import type { CandidateProfile } from './candidate-profile.js';
import type { JobReading, JobRequirement } from './job-reading.js';
import {
  isNamedIn,
  isOneOf,
  isSameTechnology,
  readNames,
  technologiesOf,
  type SkillNames,
} from './skill-names.js';
import { unmetRequest } from './unmet-request.js';

const MAX_YEARS = 50;

/** An evidence with only these words says that there is none. */
const NO_EVIDENCE = new Set(
  'no ninguna ninguno nada sin evidencia none null n a na'.split(' '),
);

/** How many times each rule acted. They say nothing of the content. */
export interface ReadingCorrections {
  /** Lowered for a technology that is not confirmed, or only planned. */
  notConfirmed: number;
  /** Requirements met, or met in part, without saying what proves it. */
  withoutEvidence: number;
  /** A best case that the portfolio does not have. */
  unknownCase: number;
  /** Years under 0 or over 50. */
  impossibleYears: number;
  /** A reason, warning or highlight that the requirements do not support. */
  contradictoryText: number;
}

export interface CorrectedReading {
  reading: JobReading;
  corrections: ReadingCorrections;
}

/**
 * Takes away what the profile contradicts, whatever the AI says. It only lowers
 * a requirement, never raises it. The profile must be the one that was sent.
 */
export function correctReading(
  reading: JobReading,
  profile: CandidateProfile,
): CorrectedReading {
  const corrections: ReadingCorrections = {
    notConfirmed: 0,
    withoutEvidence: 0,
    unknownCase: 0,
    impossibleYears: 0,
    contradictoryText: 0,
  };
  const confirmed = confirmedNames(profile);
  const names = lackingNames(profile, confirmed);
  const allLacking = readNames(names);
  const lacking = names.map((name) => readNames([name]));

  const requirements = reading.requirements.map((requirement) => {
    if (requirement.status === 'missing') return missing(requirement);
    const unmet =
      requirement.kind === 'technology'
        ? unmetRequest(requirement.text, allLacking, confirmed)
        : 'nothing';
    if (unmet === 'all') {
      corrections.notConfirmed++;
      return missing(requirement);
    }
    if (!hasEvidence(requirement)) {
      corrections.withoutEvidence++;
      return missing(requirement);
    }
    if (unmet === 'part' && requirement.status === 'met') {
      corrections.notConfirmed++;
      return { ...requirement, status: 'partial' as const };
    }
    return requirement;
  });

  let { bestCase, yearsRequired } = reading;
  if (bestCase !== null && !profile.cases.some(({ id }) => id === bestCase)) {
    corrections.unknownCase++;
    bestCase = null;
  }
  if (
    yearsRequired !== null &&
    !(yearsRequired >= 0 && yearsRequired <= MAX_YEARS)
  ) {
    corrections.impossibleYears++;
    yearsRequired = null;
  }

  const unmetNames = lacking.filter((name) =>
    requirements.some(
      ({ text, status }) =>
        status !== 'met' && isNamedIn(text, name, confirmed),
    ),
  );
  /** Whether a text names something he lacks that is not one of these. */
  const isFalse = (text: string, allowed: readonly SkillNames[]): boolean =>
    lacking.some(
      (name) => !allowed.includes(name) && isNamedIn(text, name, confirmed),
    );
  const keep = (text: string, allowed: readonly SkillNames[]): boolean => {
    if (!isFalse(text, allowed)) return true;
    corrections.contradictoryText++;
    return false;
  };
  return {
    reading: {
      ...reading,
      requirements,
      bestCase,
      yearsRequired,
      reason: keep(reading.reason, unmetNames) ? reading.reason : '',
      warnings: reading.warnings.filter((text) => keep(text, unmetNames)),
      // He cannot highlight what he does not have, even if the job asks for it.
      cvHighlights: reading.cvHighlights.filter((text) => keep(text, [])),
    },
    corrections,
  };
}

function missing(requirement: JobRequirement): JobRequirement {
  return { ...requirement, status: 'missing', evidence: '' };
}

/**
 * What he does not have. A plan to use a new version of what he knows does not
 * count, nor a plan that another job or case already did.
 */
function lackingNames(
  { notConfirmed, cases }: CandidateProfile,
  confirmed: SkillNames,
): string[] {
  const planned = cases.flatMap((item) => item.planned);
  return [
    ...notConfirmed
      .flatMap(technologiesOf)
      .filter((name) => !isOneOf(name, confirmed)),
    ...planned
      .flatMap(technologiesOf)
      .filter((name) => !isSameTechnology(name, confirmed)),
  ];
}

function hasEvidence({ evidence }: JobRequirement): boolean {
  const words = evidence.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.some((word) => !NO_EVIDENCE.has(word));
}

/** The lists of the profile, which already left out what is not confirmed. */
function confirmedNames(profile: CandidateProfile): SkillNames {
  return readNames([
    ...profile.strong,
    ...profile.domain,
    ...profile.alsoUsed,
    ...profile.familiarOnly,
    ...profile.experience.flatMap(({ stack }) => stack),
    ...profile.skills.flatMap(({ names }) => names),
    ...profile.cases.flatMap(({ stack }) => stack),
  ]);
}
