import { findAcceptedCities } from '../domain/opening-place.js';
import { findCountries } from '../domain/place-names.js';

export { isWideRegion } from '../domain/place-names.js';

/**
 * The country of a place that a source publishes only as a text, as an ISO
 * 3166-1 alpha-2 code. It is the one of the company when the place names it, or
 * one of its accepted cities, or no country at all.
 */
export function countryOfPlace(location: string, ofCompany: string): string {
  const named = findCountries(location);
  const isOfCompany =
    named.includes(ofCompany) ||
    findAcceptedCities({ location, country: ofCompany }).length > 0;
  return isOfCompany ? ofCompany : (named[0] ?? ofCompany);
}
