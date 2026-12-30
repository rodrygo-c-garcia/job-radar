import { mainCountryOf, regionOf, saysRemote } from './job-reach.js';
import { normalizeText } from './normalize-text.js';
import { findAcceptedCities } from './opening-place.js';

/** What it takes to compare an opening with another one. */
export interface ComparableOpening {
  sourceId: string;
  title: string;
  company: string;
  /** City or place, as published. */
  location: string;
  /** ISO 3166-1 alpha-2 code. */
  country: string;
  /** Remote flag of the source. */
  remote: boolean;
  /** From where it can be done, when the source says it as data. */
  acceptedFrom?: readonly string[];
  /** Whether it is in an accepted city or can be done remotely. */
  acceptedPlace: boolean;
}

// Every name and ending is as `normalizeText` writes it.

/** The names of each company that uses more than one. */
const COMPANY_NAMES = [['nexocorp', 'farmacorp']];

/** They say the legal form of a company: S.A., S.R.L., S.A.M. and Ltda. */
const LEGAL_ENDINGS = ['s a', 'sa', 's r l', 'srl', 's a m', 'ltda'];

/**
 * Whether two sources publish the same job: the same title, company and place.
 * In doubt it is not, because an alert too many is better than a job that is
 * never told. Two openings of one source are always two jobs.
 */
export function isSameJob(a: ComparableOpening, b: ComparableOpening): boolean {
  return (
    a.sourceId !== b.sourceId &&
    isSameText(titleOf(a), titleOf(b)) &&
    isSameText(companyOf(a), companyOf(b)) &&
    isSamePlace(a, b)
  );
}

/**
 * The openings of each job, in the order they come. A job has at most one of
 * each source, and an opening is in one job only: when a source publishes two
 * equal openings, a twin of another source belongs to the first one.
 */
export function groupSameJobs<T extends ComparableOpening>(
  openings: readonly T[],
): [T, ...T[]][] {
  const jobs: [T, ...T[]][] = [];
  // The twins have the same title, so an opening is compared only with those
  // jobs, and not with every stored one.
  const jobsByTitle = new Map<string, [T, ...T[]][]>();
  for (const opening of openings) {
    const title = titleOf(opening);
    const candidates = jobsByTitle.get(title) ?? [];
    jobsByTitle.set(title, candidates);
    const job = candidates.find((one) =>
      one.every((twin) => isSameJob(twin, opening)),
    );
    if (job) {
      job.push(opening);
      continue;
    }
    const newJob: [T, ...T[]] = [opening];
    candidates.push(newJob);
    jobs.push(newJob);
  }
  return jobs;
}

/** An empty text says nothing, so it is not the same as another one. */
function isSameText(a: string, b: string): boolean {
  return a !== '' && a === b;
}

function titleOf({ title }: ComparableOpening): string {
  // Otherwise C, C++ and C# would be the same.
  return normalizeText(
    title.replaceAll('+', ' plus ').replaceAll('#', ' sharp '),
  );
}

function companyOf({ company }: ComparableOpening): string {
  const whole = ` ${normalizeText(company)}`;
  const ending = LEGAL_ENDINGS.find((one) => whole.endsWith(` ${one}`));
  const name = (ending ? whole.slice(0, -ending.length) : whole).trim();
  return COMPANY_NAMES.find((names) => names.includes(name))?.[0] ?? name;
}

function isSamePlace(a: ComparableOpening, b: ComparableOpening): boolean {
  if (isRemote(a) && isRemote(b)) {
    // One for another country only is not the one that he can apply to.
    return a.acceptedPlace === b.acceptedPlace && isSameReach(a, b);
  }
  // One with two cities can be another job than one with only the first.
  return isSameText(findAcceptedCities(a).join(), findAcceptedCities(b).join());
}

/**
 * Of two remote jobs. The same one in Chile and in Peru is two, unless it is for
 * all the region.
 */
function isSameReach(a: ComparableOpening, b: ComparableOpening): boolean {
  // Its place may be all that says that it is remote, and `regionOf` needs it.
  const isWide = (one: ComparableOpening) =>
    regionOf({ ...one, remote: true }) !== null;
  return mainCountryOf(a) === mainCountryOf(b) || (isWide(a) && isWide(b));
}

/**
 * Without the description. When only that says it, an accepted place without
 * an accepted city tells it. One in an accepted city is compared by its city.
 */
function isRemote(opening: ComparableOpening): boolean {
  return (
    saysRemote(opening) ||
    (opening.acceptedPlace && findAcceptedCities(opening).length === 0)
  );
}
