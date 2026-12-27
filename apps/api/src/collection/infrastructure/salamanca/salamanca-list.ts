import { countryOfPlace } from '../../../openings/application/place-names.js';
import { htmlToText } from '../html-to-text.js';
import type { BoardJob } from '../job-board.js';
import { isRemotePlace, loadList, requiredText } from '../list-html.js';
import { removeEmails } from '../remove-emails.js';

export const SALAMANCA_JOBS = 'https://salamancasolutions.com/join-our-team/';

const COUNTRY = 'BO';
const LIST = '#open-positions';
const COUNT = /(\d+)\s+open positions?/i;

/** The jobs of the page, with their texts. Throws when one is missing. */
export function readSalamancaJobs(html: string): BoardJob[] {
  const $ = loadList(html, LIST);
  const cards = $(`${LIST} article`).toArray();
  const [, count] =
    COUNT.exec($(`${LIST} .open-positions__count`).text()) ?? [];
  if (count === undefined && cards.length > 0) {
    throw new Error('does not say how many jobs it has');
  }
  if (count !== undefined && Number(count) !== cards.length) {
    throw new Error(`has ${cards.length} of ${count} jobs`);
  }

  return cards.map((element) => {
    const card = $(element);
    const link = card.find('[data-share-url]');
    const externalId = requiredText(link.attr('data-slug'), 'address');
    const url = link.attr('data-share-url') ?? '';
    if (!url.startsWith(`${SALAMANCA_JOBS}?`)) {
      throw new Error(`has an unexpected job address: ${url}`);
    }
    // The area, the way of working and the city.
    const badges = card
      .find('.jp-badge')
      .toArray()
      .map((badge) => requiredText($(badge).text(), 'place'));
    const [, mode, ...cities] = badges;
    const location = removeEmails(
      requiredText(cities.join(', ') || mode, 'place'),
    );
    const text = card
      .find('.jp-card__summary, .jp-card__label, .jp-card__reqs')
      .toArray()
      .map((part) => $.html(part))
      .join('');
    return {
      externalId,
      url,
      title: removeEmails(
        requiredText(card.find('.jp-card__title').text(), 'title'),
      ),
      location,
      country: countryOfPlace(location, COUNTRY),
      remote: isRemotePlace(mode ?? ''),
      description: removeEmails(`${badges.join(' · ')}\n\n${htmlToText(text)}`),
    };
  });
}
