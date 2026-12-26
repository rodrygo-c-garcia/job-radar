import { findContactData } from './contact-data.js';
import {
  ProfileFileError,
  type ProfileSourceName,
} from './profile-file-error.js';
import { hasName, nameKey, nameKeys, splitNames } from './skill-names.js';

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
export interface CandidateProfile extends ProfileSource {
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

  const { isConfirmed, isOnlyPlanned } = skillRules({ profile, cv, portfolio });
  return {
    profile: {
      ...profile,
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
        stack: stackDone(item).filter(isConfirmed),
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
  const notConfirmed = nameKeys(profile.notConfirmed);
  const listed = nameKeys([
    ...profile.strong,
    ...profile.domain,
    ...profile.alsoUsed,
    ...profile.familiarOnly,
  ]);
  const planned = nameKeys(portfolio.cases.flatMap((item) => item.planned));
  const used = nameKeys([
    ...cv.experience.flatMap(({ stack }) => splitNames(stack)),
    ...portfolio.cases.flatMap(stackDone),
  ]);
  return {
    /** A longer name, as "Spring Boot" for "Spring", needs the profile. */
    isConfirmed: (name: string): boolean => {
      const key = nameKey(name);
      if (notConfirmed.has(key)) return false;
      return listed.has(key) || !hasName(name, notConfirmed);
    },
    isOnlyPlanned: (name: string): boolean => {
      const key = nameKey(name);
      return planned.has(key) && !listed.has(key) && !used.has(key);
    },
  };
}

function stackDone({
  stack,
  planned,
}: Pick<PortfolioCaseSource, 'stack' | 'planned'>): string[] {
  const pending = nameKeys(planned);
  return stack.filter((name) => !pending.has(nameKey(name)));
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
  const ownHosts = portfolio.cases.map(({ url }) =>
    new URL(url).hostname.replace(/^www\./, ''),
  );
  const sent: Record<ProfileSourceName, unknown> = {
    profile,
    cv,
    portfolio: { cases: portfolio.cases.map(withoutUrl) },
  };
  for (const source of ['profile', 'cv', 'portfolio'] as const) {
    for (const [field, text] of textsOf(sent[source])) {
      const found = findContactData(text, ownHosts);
      if (found) {
        throw new ProfileFileError(
          source,
          `${field} has ${found}, and that text is sent to the AI`,
        );
      }
    }
  }
}

/** Every text inside a value, with its field, as cases.0.summary. */
function textsOf(value: unknown, field = ''): [string, string][] {
  if (typeof value === 'string') return [[field, value]];
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, item]) =>
    textsOf(item, field ? `${field}.${key}` : key),
  );
}
