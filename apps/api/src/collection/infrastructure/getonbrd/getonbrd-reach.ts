import {
  findCountries,
  isWideRegion,
} from '../../../openings/application/place-names.js';
import type { CollectedOpening } from '../../application/ports/job-source.port.js';
import type { GetOnBrdAttributes } from './getonbrd-jobs.schema.js';

/** Where a job is and who can take it, as the site says it with data. */
export type GetOnBrdReach = Pick<
  CollectedOpening,
  'location' | 'country' | 'acceptedFrom' | 'remote'
>;

type Area = GetOnBrdAttributes['location_regions']['data'][number];

/**
 * The countries of the regions without Bolivia, by their id in the site. South
 * America is known by its name, as in the rest of the app.
 */
const OTHER_REGIONS = new Map([
  ['central_america', 'BZ CR GT HN NI PA SV'],
  ['north_america', 'CA MX US'],
  [
    'europe',
    'AD AL AT BA BE BG BY CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LI ' +
      'LT LU LV MC MD ME MK MT NL NO PL PT RO RS SE SI SK SM UA VA',
  ],
]);

export function reachOf(job: GetOnBrdAttributes): GetOnBrdReach {
  const remote =
    job.remote_modality === 'fully_remote' ||
    job.remote_modality === 'remote_local';
  const ofCompany = job.company.data.attributes.country;
  if (remote) {
    return {
      remote,
      location: job.countries.join(' / '),
      country: ofCompany,
      acceptedFrom: acceptedFromOf(job),
    };
  }
  const offices = job.countries.map(findCountries);
  const codes = sortedCodes(offices.flat());
  const isKnown = offices.every((found) => found.length > 0);
  const isInBolivia = codes.includes('BO');
  return {
    remote,
    location: officesOf(job),
    country: isInBolivia
      ? 'BO'
      : codes.includes(ofCompany)
        ? ofCompany
        : (codes[0] ?? ofCompany),
    // The words of a text about working from home do not move an office. In
    // Bolivia its city decides.
    acceptedFrom:
      isKnown && !isInBolivia && codes.length > 0 ? codes : undefined,
  };
}

/**
 * The regions and the countries add up. Undefined when they do not say whether
 * Bolivia is there, because one of them is not known.
 */
function acceptedFromOf({
  remote_modality,
  location_regions,
  location_tenants,
}: GetOnBrdAttributes): string[] | undefined {
  if (remote_modality === 'fully_remote') return ['world'];
  const areas = [...location_regions.data, ...location_tenants.data].map(
    codesOf,
  );
  const codes = sortedCodes(areas.flat());
  // It has the others that matter, and its main country is the one of the
  // company, not one of a list.
  if (codes.includes('latam')) return ['latam'];
  const isKnown = areas.every((found) => found.length > 0);
  return codes.length > 0 && (isKnown || codes.includes('BO'))
    ? codes
    : undefined;
}

function codesOf({ id, attributes: { name } }: Area): string[] {
  if (isWideRegion(name)) return ['latam'];
  return OTHER_REGIONS.get(id)?.split(' ') ?? findCountries(name);
}

/** The site gives them in any order, and a new one is not a change. */
function sortedCodes(codes: readonly string[]): string[] {
  return [...new Set(codes)].toSorted();
}

function officesOf({ location_cities, countries }: GetOnBrdAttributes): string {
  const cities = location_cities.data.map(({ attributes: { name, country } }) =>
    [name, country].filter(Boolean).join(', '),
  );
  return (cities.length > 0 ? cities : countries).join(' / ');
}
