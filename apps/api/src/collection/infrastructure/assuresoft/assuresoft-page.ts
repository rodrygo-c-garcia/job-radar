import { load } from 'cheerio';
import { z } from 'zod';
import { bolivianDay } from '../bolivian-day.js';
import { htmlToText } from '../html-to-text.js';
import type { BoardPage } from '../job-board.js';
import { readJsonLd } from '../json-ld.js';
import { isWholePage } from '../list-html.js';
import { removeEmails } from '../remove-emails.js';

const webPageSchema = z.object({
  mainEntity: z.object({
    '@type': z.literal('JobPosting'),
    datePosted: bolivianDay,
  }),
});

/**
 * The text comes from the page, because its data for search engines has it
 * without the lists. The site gives as `datePosted` the day of the visit, so it is
 * not used.
 */
export function readAssureSoftPage(html: string): BoardPage | null {
  if (!isWholePage(html)) return null;
  const page = readJsonLd(html, webPageSchema);
  const description = htmlToText(load(html)('.job-content').html() ?? '');
  if (!page || !description) return null;
  return {
    description: removeEmails(description),
    postedAt: null,
  };
}
