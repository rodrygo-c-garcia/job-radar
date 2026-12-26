import { findContactData, wordsOf } from './contact-data.js';
import {
  ProfileFileError,
  type ProfileSourceName,
} from './profile-file-error.js';
import {
  isOneOf,
  isRelatedTo,
  readNames,
  splitNames,
  withoutNames,
} from './skill-names.js';

/** What the profile file says. It wins over the other two. */
export interface ProfileSource {
  target: string;
  yearsOfExperience: number;
  degree: string;
  cities: string[];
  modalities: string[];
  strong: string[];
  domain: string[];
  alsoUsed: string[];
  familiarOnly: string[];
  /** Never a skill, whatever the CV or the portfolio say. */
  notConfirmed: string[];
  limits: string[];
  /**
   * Texts such as the name of the candidate. They are never sent: one of them
   * in what would be sent is an error.
   */
  neverSend?: string[];
  languages: { spanish: string; english: string };
}

export interface JobSource {
  role: string;
  company: string;
  dates: string;
  /** Names separated by commas. */
  stack: string;
  bullets: string[];
}

export interface Education {
  title: string;
  institution: string;
  dates: string;
}

/** Without its headline and languages: the profile has its own. */
export interface CvSource {
  experience: JobSource[];
  education: Education[];
  /** Each value has names separated by commas. */
  skills: { label: string; value: string }[];
}

export interface PortfolioCaseSource {
  name: string;
  year: string;
  /** Only to show it to the candidate. It is never sent. */
  url: string;
  status: string;
  role: string;
  stack: string[];
  /** Not done yet, so never a skill. */
  planned: string[];
  summary: string;
  problem: string;
  decisions: { pattern: string; quote: string; why?: string }[];
  testing: string | null;
  contribution: string[];
  outcome: string;
  lessons: string;
}

export interface ProfileSources {
  profile: ProfileSource;
  cv: CvSource;
  portfolio: { cases: PortfolioCaseSource[] };
}

export interface Job extends Omit<JobSource, 'stack'> {
  stack: string[];
}

export interface PortfolioCase extends Omit<PortfolioCaseSource, 'url'> {
  id: string;
}

/** All that the analysis knows about the candidate, and all that is sent. */
export interface CandidateProfile extends Omit<ProfileSource, 'neverSend'> {
  experience: Job[];
  education: Education[];
  skills: { label: string; names: string[] }[];
  cases: PortfolioCase[];
}

export interface BuiltProfile {
  profile: CandidateProfile;
  /** The address of each case, by its id. It stays here. */
  caseUrls: ReadonlyMap<string, string>;
}

const NO_NAMES = readNames([]);

/**
 * Joins the three sources. What is not confirmed, or only planned, stays under
 * its own name and leaves the lists of skills. The texts are sent as they are,
 * so contact data in one is an error: cleaning it would hide that a private
 * file has what it must not have, and what surrounds it could still tell more.
 */
export function buildCandidateProfile({
  profile,
  cv,
  portfolio,
}: ProfileSources): BuiltProfile {
  const ids = caseIds(portfolio.cases);
  refuseContactData({ profile, cv, portfolio });

  const { neverSend: _, ...sentProfile } = profile;
  const { isConfirmed, isOnlyPlanned, isDoneIn } = skillRules({
    profile,
    cv,
    portfolio,
  });
  return {
    profile: {
      ...sentProfile,
      strong: profile.strong.filter(isConfirmed),
      domain: profile.domain.filter(isConfirmed),
      alsoUsed: profile.alsoUsed.filter(isConfirmed),
      familiarOnly: profile.familiarOnly.filter(isConfirmed),
      experience: cv.experience.map((job) => ({
        ...job,
        stack: splitNames(job.stack).filter(isConfirmed),
      })),
      education: cv.education,
      skills: cv.skills
        .map(({ label, value }) => ({
          label,
          names: splitNames(value).filter(
            (name) => isConfirmed(name) && !isOnlyPlanned(name),
          ),
        }))
        .filter(({ names }) => names.length > 0),
      cases: portfolio.cases.map((item, index) => ({
        id: ids[index]!,
        ...withoutUrl(item),
        stack: item.stack.filter(
          (name) => isConfirmed(name) && isDoneIn(item, name),
        ),
      })),
    },
    caseUrls: new Map(
      portfolio.cases.map(({ url }, index) => [ids[index]!, url]),
    ),
  };
}

/**
 * The text of the profile that is sent, the same for the same content whatever
 * the order of its keys. Its hash is the version of the profile.
 */
export function serializeProfile(profile: CandidateProfile): string {
  return JSON.stringify(profile, (_, value: unknown) =>
    value !== null && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(
          Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : value,
  );
}

function skillRules({ profile, cv, portfolio }: ProfileSources) {
  const notConfirmed = readNames(profile.notConfirmed);
  const lists = [
    ...profile.strong,
    ...profile.domain,
    ...profile.alsoUsed,
    ...profile.familiarOnly,
  ];
  const listed = withoutNames(readNames(lists), notConfirmed);
  const planned = readNames(portfolio.cases.flatMap((item) => item.planned));
  const used = [
    ...cv.experience.flatMap(({ stack }) => splitNames(stack)),
    ...portfolio.cases.flatMap((item) => {
      const pending = readNames(item.planned);
      return item.stack.filter(
        (name) =>
          !isOneOf(name, pending) && !isRelatedTo(name, pending, NO_NAMES),
      );
    }),
  ];
  const proven = withoutNames(readNames([...lists, ...used]), notConfirmed);
  return {
    /** A related name, as "Spring Boot" for "Spring", needs the profile. */
    isConfirmed: (name: string): boolean =>
      !isOneOf(name, notConfirmed) && !isRelatedTo(name, notConfirmed, listed),
    isOnlyPlanned: (name: string): boolean =>
      isRelatedTo(name, planned, proven),
    /** What the case itself plans is not done in it, even if proven elsewhere. */
    isDoneIn: (item: PortfolioCaseSource, name: string): boolean => {
      const pending = readNames(item.planned);
      return !isOneOf(name, pending) && !isRelatedTo(name, pending, proven);
    },
  };
}

/** From the names, so an id is the same when the cases change their order. */
function caseIds(cases: readonly PortfolioCaseSource[]): string[] {
  const ids: string[] = [];
  for (const [index, { name }] of cases.entries()) {
    const id = name
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-|-$/g, '');
    if (!id || ids.includes(id)) {
      throw new ProfileFileError(
        'portfolio',
        `cases.${index}.name needs letters or numbers that no other case has`,
      );
    }
    ids.push(id);
  }
  return ids;
}

function withoutUrl(item: PortfolioCaseSource): Omit<PortfolioCase, 'id'> {
  const copy: Omit<PortfolioCaseSource, 'url'> & { url?: string } = { ...item };
  delete copy.url;
  return copy;
}

function refuseContactData({ profile, cv, portfolio }: ProfileSources): void {
  const { neverSend = [], ...sentProfile } = profile;
  const forbidden = neverSend.map(wordsOf);
  const useless = forbidden.indexOf('');
  if (useless >= 0) {
    throw new ProfileFileError(
      'profile',
      `neverSend.${useless} needs letters or numbers`,
    );
  }
  const sent: Record<ProfileSourceName, unknown> = {
    profile: sentProfile,
    cv,
    portfolio: { cases: portfolio.cases.map(withoutUrl) },
  };
  for (const source of ['profile', 'cv', 'portfolio'] as const) {
    for (const [field, text] of textsOf(sent[source])) {
      const found = findContactData(text) ?? findForbidden(text, forbidden);
      if (found) {
        throw new ProfileFileError(
          source,
          `${field} has ${found}, and that text is sent to the AI`,
        );
      }
    }
  }
}

function findForbidden(
  text: string,
  forbidden: readonly string[],
): string | null {
  const words = wordsOf(text);
  return forbidden.some((entry) => words.includes(entry))
    ? 'a text of neverSend'
    : null;
}

/** Every text inside a value, with its field, as cases.0.summary. */
function textsOf(value: unknown, field = ''): [string, string][] {
  if (typeof value === 'string') return [[field, value]];
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, item]) =>
    textsOf(item, field ? `${field}.${key}` : key),
  );
}
