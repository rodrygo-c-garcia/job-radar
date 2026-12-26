import type { CandidateProfile } from './candidate-profile.js';
import type { JobReading, JobRequirement } from './job-reading.js';
import {
  isNamedIn,
  readNames,
  splitAlternatives,
  type SkillNames,
} from './skill-names.js';

const MAX_YEARS = 50;

/** How many times each rule acted. They say nothing of the content. */
export interface ReadingCorrections {
  /** Technologies that are not confirmed, or only planned. */
  notConfirmed: number;
  /** Requirements met, or met in part, without saying what proves it. */
  withoutEvidence: number;
  /** A best case that the portfolio does not have. */
  unknownCase: number;
  /** Years under 0 or over 50. */
  impossibleYears: number;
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
  };
  const isContradicted = contradictionRule(profile);

  const requirements = reading.requirements.map((requirement) => {
    if (requirement.status === 'missing') return missing(requirement);
    if (requirement.kind === 'technology' && isContradicted(requirement.text)) {
      corrections.notConfirmed++;
      return missing(requirement);
    }
    if (!requirement.evidence.trim()) {
      corrections.withoutEvidence++;
      return missing(requirement);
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
  return {
    reading: { ...reading, requirements, bestCase, yearsRequired },
    corrections,
  };
}

function missing(requirement: JobRequirement): JobRequirement {
  return { ...requirement, status: 'missing', evidence: '' };
}

/**
 * Whether a requirement needs a technology that he does not have. One of its
 * alternatives is enough, but only if the profile confirms it: "C# o similares"
 * is still C#.
 */
function contradictionRule(
  profile: CandidateProfile,
): (text: string) => boolean {
  const pending = readNames([
    ...profile.notConfirmed,
    ...profile.cases.flatMap(({ planned }) => planned),
  ]);
  const confirmed = confirmedNames(profile);
  return (text) => {
    const alternatives = splitAlternatives(text);
    const possible = alternatives.filter(
      (alternative) => !isNamedIn(alternative, pending, confirmed),
    );
    return (
      possible.length < alternatives.length &&
      !possible.some((alternative) => isNamedIn(alternative, confirmed))
    );
  };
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
