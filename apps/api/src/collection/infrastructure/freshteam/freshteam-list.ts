import { findCountries } from '../../../openings/application/place-names.js';
import type { BoardJob } from '../job-board.js';
import { loadList, requiredText, shortenPlace } from '../list-html.js';
import { removeEmails } from '../remove-emails.js';

const LIST = '[data-portal-id="jobs_list"]';
/** The only addresses that the robots.txt of Freshteam allows. */
const JOB_PATH = /^\/jobs\/([\w-]+)\/[^/]+$/;

export interface FreshteamSite {
  /** Such as https://tugerente.freshteam.com. */
  origin: string;
  /** For a job that names no country. */
  country: string;
}

/** The jobs of a company. Throws when one is not as expected. */
export function readFreshteamJobs(
  html: string,
  { origin, country }: FreshteamSite,
): BoardJob[] {
  const $ = loadList(html, LIST);
  const links = $(`${LIST} a`).toArray();
  const titles = $(`${LIST} .job-title`);
  if (links.length !== titles.length) {
    throw new Error(
      `has ${links.length} links to jobs and ${titles.length} titles`,
    );
  }
  return links.map((element) => {
    const link = $(element);
    const href = link.attr('href') ?? '';
    const url = URL.parse(href, origin);
    const [, externalId] = JOB_PATH.exec(url?.pathname ?? '') ?? [];
    if (!url || url.origin !== origin || !externalId) {
      throw new Error(`has an unexpected job address: ${href}`);
    }
    const remote = link.attr('data-portal-remote-location');
    if (remote !== 'true' && remote !== 'false') {
      throw new Error(`does not say if a job is remote: ${href}`);
    }
    const location = removeEmails(
      shortenPlace(
        // A remote job can have no office.
        remote === 'true' && !link.attr('data-portal-location')
          ? 'Remote'
          : requiredText(link.attr('data-portal-location'), 'place'),
      ),
    );
    return {
      externalId,
      url: url.origin + url.pathname,
      title: removeEmails(
        requiredText(link.find('.job-title').text(), 'title'),
      ),
      location,
      country: findCountries(location)[0] ?? country,
      remote: remote === 'true',
    };
  });
}
