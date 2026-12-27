import { type CheerioAPI, load } from 'cheerio';
import { isWideRegion } from '../../openings/application/place-names.js';

const ON_SITE = /\bon[ -]?site\b|\bpresencial\b/i;

/** The parser also accepts a page cut in the middle. */
export function isWholePage(html: string): boolean {
  return html.includes('</html>');
}

/**
 * The page of a list, which has to be whole: one cut in the middle has only
 * some of its jobs.
 */
export function loadList(html: string, container: string): CheerioAPI {
  const $ = load(html);
  if (!isWholePage(html) || $(container).length !== 1) {
    throw new Error('is not the list of jobs, or is not complete');
  }
  return $;
}

/** In one line. Throws without it. */
export function requiredText(text: string | undefined, what: string): string {
  const line = text?.replace(/\s+/g, ' ').trim();
  if (!line) throw new Error(`has a job without ${what}`);
  return line;
}

/** "Bolivia (Plurinational State of)" is only the formal name of the country. */
export function shortenPlace(place: string): string {
  return place.replace(/,? \(?Plurinational State of\)?/g, '').trim();
}

/** Whether a place says it. Nobody goes to an office in all of "LATAM". */
export function isRemotePlace(place: string): boolean {
  if (ON_SITE.test(place)) return false;
  return /\bremot[eo]\b/i.test(place) || isWideRegion(place);
}
