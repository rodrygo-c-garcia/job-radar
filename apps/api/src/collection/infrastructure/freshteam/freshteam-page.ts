import { load } from 'cheerio';
import { z } from 'zod';
import { htmlToText } from '../html-to-text.js';
import type { BoardPage } from '../job-board.js';
import { readJsonLd } from '../json-ld.js';
import { removeEmails } from '../remove-emails.js';

const postingSchema = z.object({
  '@type': z.literal('JobPosting'),
  // HTML that is escaped once more.
  description: z.string().transform((html) => load(html, null, false).text()),
  // "2026-03-05 16:59:34 UTC".
  datePosted: z
    .string()
    .regex(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d UTC$/)
    .transform((date) => new Date(date.replace(' ', 'T').replace(' UTC', 'Z')))
    .pipe(z.date()),
});

export function readFreshteamPage(html: string): BoardPage | null {
  const posting = readJsonLd(html, postingSchema);
  const description = htmlToText(posting?.description ?? '');
  if (!posting || !description) return null;
  return {
    description: removeEmails(description),
    postedAt: posting.datePosted,
  };
}
