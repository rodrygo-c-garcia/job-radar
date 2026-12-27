import { load } from 'cheerio';
import { z } from 'zod';
import { bolivianDay } from '../bolivian-day.js';
import { htmlToText } from '../html-to-text.js';
import type { BoardPage } from '../job-board.js';
import { readJsonLd } from '../json-ld.js';
import { isWholePage } from '../list-html.js';
import { removeEmails } from '../remove-emails.js';

const postingSchema = z.object({
  '@type': z.literal('JobPosting'),
  datePosted: bolivianDay,
});

/** Its data for search engines has only a summary of the text. */
export function readContablyPage(html: string): BoardPage | null {
  if (!isWholePage(html)) return null;
  const posting = readJsonLd(html, postingSchema);
  const body = load(html)('.job-body');
  body.find('.apply-box').remove();
  const description = htmlToText(body.html() ?? '');
  if (!posting || !description) return null;
  return {
    description: removeEmails(description),
    postedAt: posting.datePosted,
  };
}
