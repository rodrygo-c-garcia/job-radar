import { load } from 'cheerio';
import { z } from 'zod';

export const TRABAJITO_SITE = 'https://www.trabajito.com.bo';

/** What the sitemap says about a job. */
export interface ListedJob {
  /** The code at the end of the address. */
  externalId: string;
  url: string;
  /** Words of the address: a city, or "remoto". */
  city: string;
  /** Words of the address: the title and the company, together. */
  title: string;
  lastModified: Date;
}

const JOBS_PATH = '/trabajo/';
const JOB_PATH = /^\/trabajo\/([^/]+)\/([^/]+)-([A-Z0-9]{4,})$/;
const lastmodSchema = z.iso.datetime({ offset: true });

/**
 * The jobs of the sitemap, each one once. Throws when something is not as
 * expected: a job that is missing here would be taken as closed.
 */
export function readSitemap(xml: string): ListedJob[] {
  const $ = load(xml, { xml: true });
  // The parser accepts a file cut in the middle, which has only some jobs.
  if ($.root().children('urlset').length !== 1 || !/<\/urlset>\s*$/.test(xml)) {
    throw new Error('is not a sitemap, or is not complete');
  }

  const jobs = new Map<string, ListedJob>();
  for (const element of $('urlset > url').toArray()) {
    const url = URL.parse($(element).children('loc').text().trim());
    if (url?.origin !== TRABAJITO_SITE) continue;
    if (!url.pathname.startsWith(JOBS_PATH)) continue;
    const lastmod = $(element).children('lastmod').text().trim();
    const job = readJob(url, lastmod);
    jobs.set(job.externalId, job);
  }
  if (jobs.size === 0) throw new Error('has no jobs');
  return [...jobs.values()];
}

function readJob({ origin, pathname }: URL, lastmod: string): ListedJob {
  const [, city, title, code] = JOB_PATH.exec(pathname) ?? [];
  if (!city || !title || !code) {
    throw new Error(`has an unexpected job address: ${pathname}`);
  }
  if (!lastmodSchema.safeParse(lastmod).success) {
    throw new Error(`has no valid lastmod for ${pathname}`);
  }
  return {
    externalId: code,
    url: origin + pathname,
    city: wordsOf(city),
    title: wordsOf(title),
    lastModified: new Date(lastmod),
  };
}

function wordsOf(part: string): string {
  return part.replaceAll('-', ' ');
}
