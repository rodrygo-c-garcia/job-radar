import type { CheerioAPI } from 'cheerio';
import { countryOfPlace } from '../../../openings/application/place-names.js';
import { htmlToText } from '../html-to-text.js';
import type { BoardJob } from '../job-board.js';
import { isRemotePlace, loadList } from '../list-html.js';
import { removeEmails } from '../remove-emails.js';

const SITE = 'https://www.indatta.com';
export const INDATTA_JOBS = `${SITE}/encuentra-tu-oportunidad-laboral-en-indatta/`;

const COUNTRY = 'BO';
/** Where the company is, for a job that names no place. */
const DEFAULT_PLACE = 'Santa Cruz';
const LIST = '[data-elementor-type="wp-page"]';
const JOB_PATH = /^\/trabajo\/([^/]+)\/$/;
const TENDER = /^licitacion/;
/** "Base: Santa Cruz". */
const PLACE = /\bBase:\s*(\S.*)/;

type Selection = ReturnType<CheerioAPI>;

/**
 * The jobs of a page that is written by hand, so only the address of each one is
 * sure. Its title is the first bold text or heading beside it, or the words of
 * its address. The tenders of the company are not jobs.
 */
export function readIndattaJobs(html: string): BoardJob[] {
  const $ = loadList(html, LIST);
  const links = new Map<string, Selection>();
  for (const element of $(`${LIST} a`).toArray()) {
    const link = $(element);
    const url = URL.parse(link.attr('href') ?? '', INDATTA_JOBS);
    const [, slug] = JOB_PATH.exec(url?.pathname ?? '') ?? [];
    if (url?.origin === SITE && slug) {
      links.set(slug, link);
    } else if (/postula/i.test(link.text())) {
      throw new Error(`has an unexpected job address: ${url?.href}`);
    }
  }

  return [...links]
    .filter(([slug]) => !TENDER.test(slug))
    .map(([slug, link]) => {
      const block = blockOf(link);
      const [, place] = PLACE.exec(htmlToText(block.html() ?? '')) ?? [];
      const location = removeEmails(place?.trim() ?? DEFAULT_PLACE);
      return {
        externalId: slug,
        url: `${SITE}/trabajo/${slug}/`,
        title: removeEmails(titleOf($, block) ?? slug.replaceAll('-', ' ')),
        location,
        country: countryOfPlace(location, COUNTRY),
        remote: isRemotePlace(location),
      };
    });
}

/** The section of a job, or its column when the section has several. */
function blockOf(link: Selection): Selection {
  const section = link.closest('.elementor-top-section');
  const buttons = section.find('a.elementor-button[href*="/trabajo/"]');
  return buttons.length > 1 ? link.closest('.elementor-column') : section;
}

function titleOf($: CheerioAPI, block: Selection): string | undefined {
  return (
    block
      .find('strong, h2, h3, h4')
      .toArray()
      .map((element) => $(element).text().replace(/\s+/g, ' ').trim())
      // "Base:" and "Postula y conoce todos los detalles del cargo."
      .find((text) => text !== '' && !/[:.]$/.test(text))
  );
}
