import {
  findPlaceCountries,
  isInLatam,
  isWideRegion,
  namesNoCity,
} from './place-names.js';
import { isRemoteWork } from './remote-work.js';

/** What says in which countries a job is, or can be done. */
export interface JobReach {
  title: string;
  /** City or place, as published. */
  location: string;
  /** ISO 3166-1 alpha-2 code, as published. It can be the one of the company. */
  country: string;
  /** Remote flag of the source. */
  remote: boolean;
  /**
   * From where a remote job can be done, only when the source says it as data
   * and not with words: ISO codes, `latam` for all the region or `world`.
   */
  acceptedFrom?: readonly string[];
}

type AcceptedFrom = JobReach['acceptedFrom'];

const HOME = 'BO';
/** They have Bolivia, and they are not one country. */
const WIDE_AREAS = ['latam', 'world'];

/** Whether the source says that somebody in Bolivia can do the job. */
export function canBeDoneFromBolivia(
  acceptedFrom: AcceptedFrom,
): 'yes' | 'no' | 'unknown' {
  if (!acceptedFrom?.length) return 'unknown';
  return acceptedFrom.some((one) => one === HOME || isWideArea(one))
    ? 'yes'
    : 'no';
}

/** The country of the job: not the one of its company, when it is not accepted. */
export function mainCountryOf({
  country,
  acceptedFrom,
}: Pick<JobReach, 'country' | 'acceptedFrom'>): string {
  const accepted = acceptedCountries(acceptedFrom);
  const isAccepted =
    accepted.includes(country) || isInWideArea(country, acceptedFrom);
  return isAccepted ? country : (accepted[0] ?? country);
}

/**
 * Every country where the job is or can be done, always in the same order. It
 * has at least the main one, also when the job is for all the region.
 */
export function countriesOf(job: JobReach): string[] {
  return [...new Set([mainCountryOf(job), ...namedCountries(job)])].toSorted();
}

/** `latam` for a remote job of several countries of the region, or of all of it. */
export function regionOf(job: JobReach): 'latam' | null {
  const isWidePlace = !job.acceptedFrom?.length && isWideRegion(job.location);
  const isWide = isWidePlace || !!job.acceptedFrom?.some(isWideArea);
  const inLatam = new Set(namedCountries(job).filter(isInLatam));
  const isForSeveral = isWide || inLatam.size > 1;
  // Nobody goes to an office in all of "LATAM".
  const isRemote =
    saysRemote(job) || (isWidePlace && namesNoCity(job.location));
  return isForSeveral && isRemote ? 'latam' : null;
}

/** By the source, the title or the place: a list has no descriptions. */
export function saysRemote(
  job: Pick<JobReach, 'title' | 'location' | 'remote'>,
): boolean {
  return isRemoteWork({ ...job, description: '' });
}

/** The data of the source goes before the words of the place. */
function namedCountries({ acceptedFrom, location }: JobReach): string[] {
  return acceptedFrom?.length
    ? acceptedCountries(acceptedFrom)
    : findPlaceCountries(location);
}

function acceptedCountries(acceptedFrom: AcceptedFrom): string[] {
  return (acceptedFrom ?? []).filter((one) => !isWideArea(one));
}

function isInWideArea(country: string, acceptedFrom: AcceptedFrom): boolean {
  return !!acceptedFrom?.some(
    (area) => area === 'world' || (area === 'latam' && isInLatam(country)),
  );
}

function isWideArea(area: string): boolean {
  return WIDE_AREAS.includes(area);
}
