import {
  findAcceptedCities,
  findCitiesInText,
  type OpeningPlace,
} from '../domain/opening-place.js';
import { findCountries, namesNoCity } from '../domain/place-names.js';

export { findMainCities } from '../domain/opening-place.js';
export { findCountries, isWideRegion } from '../domain/place-names.js';

/**
 * Whether a job is in one of the cities where he can go to an office, by the
 * same rule that accepts it on site.
 */
export function isInHisCities(
  opening: Pick<OpeningPlace, 'country' | 'location'>,
): boolean {
  return findAcceptedCities(opening).length > 0;
}

/**
 * Whether a job whose place names no city, as "Bolivia", names one of his in its
 * title or its description. In doubt it does.
 */
export function mayBeInHisCities({
  country,
  location,
  title,
  description,
}: Pick<
  OpeningPlace,
  'country' | 'location' | 'title' | 'description'
>): boolean {
  return (
    namesNoCity(location) &&
    [title, description].some(
      (text) => findCitiesInText(text, country).length > 0,
    )
  );
}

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
