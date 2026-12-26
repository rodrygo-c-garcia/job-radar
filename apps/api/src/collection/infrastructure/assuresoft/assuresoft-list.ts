import {
  findCountries,
  isWideRegion,
} from '../../../openings/application/place-names.js';
import type { BoardJob } from '../job-board.js';
import { loadList, requiredText } from '../list-html.js';
import { removeEmails } from '../remove-emails.js';

export const ASSURESOFT_SITE = 'https://www.assuresoft.com';

/** The company is of Bolivia: it names the country of its jobs elsewhere. */
const COUNTRY = 'BO';
const JOB_PATH = /^\/careers\/open-positions\/jobs\/[^/]+\/(\d+)$/;
const ON_SITE = /\bon[ -]?site\b|\bpresencial\b/i;

/** The jobs of the page of open positions. Throws when one is not as expected. */
export function readOpenPositions(html: string): BoardJob[] {
  const $ = loadList(html, '#jobs_container');
  const items = $('#jobs_container li').toArray();
  const links = $('a[href*="/open-positions/jobs/"]');
  if (items.length !== links.length) {
    throw new Error(
      `has ${links.length} links to jobs and ${items.length} jobs`,
    );
  }
  return items.map((element) => {
    const item = $(element);
    const href = item.find('a').attr('href') ?? '';
    const url = URL.parse(href, ASSURESOFT_SITE);
    const [, externalId] = JOB_PATH.exec(url?.pathname ?? '') ?? [];
    if (!url || url.origin !== ASSURESOFT_SITE || !externalId) {
      throw new Error(`has an unexpected job address: ${href}`);
    }
    const location = removeEmails(
      requiredText(item.find('.country').text(), 'place'),
    );
    const countries = findCountries(location);
    return {
      externalId,
      url: url.origin + url.pathname,
      title: removeEmails(
        requiredText(item.find('.job-title-card').text(), 'title'),
      ),
      location,
      country: countries.includes(COUNTRY)
        ? COUNTRY
        : (countries[0] ?? COUNTRY),
      remote: isRemote(location),
    };
  });
}

/** Nobody goes to an office in all of "LATAM". */
function isRemote(place: string): boolean {
  if (ON_SITE.test(place)) return false;
  return /\bremot[eo]\b/i.test(place) || isWideRegion(place);
}
