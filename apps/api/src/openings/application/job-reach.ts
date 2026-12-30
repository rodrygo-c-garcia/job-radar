import {
  type JobReach,
  mainCountryOf,
  regionOf,
  saysRemote,
} from '../domain/job-reach.js';
import {
  countryInSpanish,
  findPlaceCountries,
  namesCountry,
  namesNoCity,
  namesWideRegion,
} from '../domain/place-names.js';

export {
  canBeDoneFromBolivia,
  countriesOf,
  mainCountryOf,
  regionOf,
} from '../domain/job-reach.js';

/** The place of a job of another country, in parts and without repeating any. */
export interface ForeignPlace {
  /** As published. Empty when the region says the same or more. */
  place: string;
  /** In Spanish. Null when the place or the region says it. */
  country: string | null;
  /** Null when the job is for one country, or when the place says it. */
  region: 'LATAM' | null;
  isRemote: boolean;
}

/** Null for a job of Bolivia, whose place says enough. */
export function foreignPlaceOf(job: JobReach): ForeignPlace | null {
  const { location } = job;
  const country = mainCountryOf(job);
  if (country === 'BO') return null;
  if (regionOf(job) === null) {
    return {
      place: location,
      country: namesCountry(location, country)
        ? null
        : countryInSpanish(country),
      region: null,
      isRemote: saysRemote(job),
    };
  }
  const place = namesNoCity(location) ? '' : location;
  const saysIt = namesWideRegion(place) || findPlaceCountries(place).length > 1;
  return {
    place,
    country: null,
    region: saysIt ? null : 'LATAM',
    isRemote: true,
  };
}
