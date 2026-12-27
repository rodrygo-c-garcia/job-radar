import { countryOfPlace } from '../../../openings/application/place-names.js';
import { htmlToText } from '../html-to-text.js';
import type { BoardJob } from '../job-board.js';
import { isRemotePlace, loadList, requiredText } from '../list-html.js';
import { removeEmails } from '../remove-emails.js';

export const CONTABLY_CAREERS = 'https://contably.co/careers.html';

const COUNTRY = 'BO';
const LIST = '.roles-grid';
const JOB_PATH = /^\/jobs\/([\w-]+)$/;
/** Some jobs have no page: they lead to the form below the list. */
const FORM = '#apply';
const FLAGS = /\p{Regional_Indicator}/gu;

/**
 * The jobs of the careers page, in English, which is how it opens. Throws when
 * one is not as expected.
 */
export function readCareers(html: string): BoardJob[] {
  const $ = loadList(html, LIST);
  return $(`${LIST} > *`)
    .toArray()
    .map((element) => {
      const card = $(element);
      const title = removeEmails(
        requiredText(card.find('.role-title.en').text(), 'title'),
      );
      const location = removeEmails(
        requiredText(
          card.find('.role-tag.en').first().text().replace(FLAGS, ''),
          'place',
        ),
      );
      return {
        ...readAddress(card.attr('href') ?? '', title),
        ...(card.attr('href') === FORM && {
          description: removeEmails(
            htmlToText(card.find('.role-desc.en').html() ?? ''),
          ),
        }),
        title,
        location,
        country: countryOfPlace(location, COUNTRY),
        remote: isRemotePlace(location),
      };
    });
}

function readAddress(
  href: string,
  title: string,
): Pick<BoardJob, 'externalId' | 'url'> {
  if (href === FORM) {
    const externalId = title
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean)
      .join('-');
    return { externalId, url: CONTABLY_CAREERS + FORM };
  }
  const url = URL.parse(href, CONTABLY_CAREERS);
  const [, externalId] = JOB_PATH.exec(url?.pathname ?? '') ?? [];
  if (url?.origin !== new URL(CONTABLY_CAREERS).origin || !externalId) {
    throw new Error(`has an unexpected job address: ${href}`);
  }
  return { externalId, url: url.origin + url.pathname };
}
