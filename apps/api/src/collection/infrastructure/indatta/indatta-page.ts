import { load } from 'cheerio';
import { bolivianDay } from '../bolivian-day.js';
import { htmlToText } from '../html-to-text.js';
import type { BoardPage } from '../job-board.js';
import { isWholePage } from '../list-html.js';
import { removeEmails } from '../remove-emails.js';

/**
 * The page of WP Job Manager, a plugin of WordPress. When a job expires, it has
 * a message in the place of the text.
 */
export function readIndattaPage(html: string): BoardPage | 'gone' | null {
  if (!isWholePage(html)) return null;
  const $ = load(html);
  if ($('.job_listing.status-expired').length > 0) return 'gone';
  const job = $('.single_job_listing');
  const text = job.find('.job_description');
  const description = htmlToText((text.length > 0 ? text : job).html() ?? '');
  if (!description) return null;
  // The text of the job can have other dates.
  const posted = job.find('.date-posted time').attr('datetime');
  const day = bolivianDay.safeParse(posted);
  return {
    description: removeEmails(description),
    postedAt: day.success ? day.data : null,
  };
}
