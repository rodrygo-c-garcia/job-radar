import { type CheerioAPI, load } from 'cheerio';

/**
 * The page of a list, which has to be whole: the parser accepts one cut in the
 * middle, with only some of its jobs.
 */
export function loadList(html: string, container: string): CheerioAPI {
  const $ = load(html);
  if (!/<\/html>\s*$/.test(html) || $(container).length !== 1) {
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
