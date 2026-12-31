import { findCountries } from '../../../openings/application/place-names.js';
import type { CollectedOpening } from '../../application/ports/job-source.port.js';
import type { HimalayasJob } from './himalayas-jobs.schema.js';

/** What the standard keeps for a country that is not known. */
const UNKNOWN_COUNTRY = 'ZZ';
/**
 * With Bolivia and more countries than these, a job is for all the region. Most
 * of them name 14 or 45, and nobody looks for a job of Anguilla.
 */
const MOST_COUNTRIES = 12;

type Reach = Pick<CollectedOpening, 'country' | 'acceptedFrom'>;

/** Who can take a job. The site does not say the country of its company. */
export function reachOf({ locationRestrictions }: HimalayasJob): Reach {
  if (locationRestrictions.length === 0) {
    return { country: UNKNOWN_COUNTRY, acceptedFrom: ['world'] };
  }
  const codes = [
    ...new Set(
      locationRestrictions.flatMap((name) => {
        const found = findCountries(name);
        return found.length > 0 ? found : UNKNOWN_COUNTRY;
      }),
    ),
  ].toSorted();
  const acceptsBolivia = codes.includes('BO');
  if (acceptsBolivia && codes.length > MOST_COUNTRIES) {
    return { country: UNKNOWN_COUNTRY, acceptedFrom: ['latam'] };
  }
  const isKnown = !codes.includes(UNKNOWN_COUNTRY);
  return {
    // One of several is not of Bolivia because it accepts it.
    country: codes.find((code) => code !== 'BO') ?? 'BO',
    // An unknown one could be a region with Bolivia.
    acceptedFrom: acceptsBolivia || isKnown ? codes : undefined,
  };
}
