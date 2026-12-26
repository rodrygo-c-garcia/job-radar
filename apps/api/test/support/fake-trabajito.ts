import { readFileSync } from 'node:fs';

export const SITE = 'https://www.trabajito.com.bo';
const FOLDER = '../../src/collection/infrastructure/trabajito/';

export const readFixture = (name: string): string =>
  readFileSync(new URL(FOLDER + name, import.meta.url), 'utf8');

const JOB_PAGE = readFixture('job-page.fixture.html');
const POSTING = /\{[^<]*?"@type": "JobPosting"[\s\S]*?(?=<\/script>)/;

/** The page of the fixture, with some fields of its posting changed. */
export function jobPage(changes: Record<string, unknown> = {}): string {
  const [text = ''] = POSTING.exec(JOB_PAGE) ?? [];
  const posting = { ...(JSON.parse(text) as object), ...changes };
  return JOB_PAGE.replace(POSTING, () => JSON.stringify(posting));
}

export interface FakeJob {
  lastmod: string;
  /** The page, an error status, or an error of the network. */
  page: string | number | Error;
}

/** Stands for the site: a sitemap and the page of each job in it. */
export class FakeTrabajito {
  /** By address, as "santa-cruz/ingeniero-de-software-glow-C4WJ". */
  readonly jobs = new Map<string, FakeJob>();
  /** Replaces the sitemap of the jobs. */
  sitemap: string | number | Error | null = null;
  /** What was asked, in order: "sitemap" or the address of a job. */
  readonly visits: string[] = [];
  readonly requests: Request[] = [];

  publish(address: string, job: Partial<FakeJob> = {}): this {
    this.jobs.set(address, {
      lastmod: '2026-12-17T11:26:02-04:00',
      page: jobPage(),
      ...job,
    });
    return this;
  }

  /** The visits since the last call. */
  takeVisits(): string[] {
    return this.visits.splice(0);
  }

  readonly fetch: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    this.requests.push(request);
    await Promise.resolve();
    if (request.url === `${SITE}/sitemap.xml`) {
      this.visits.push('sitemap');
      return answer(this.sitemap ?? this.writeSitemap());
    }
    const address = request.url.replace(`${SITE}/trabajo/`, '');
    this.visits.push(address);
    const job = this.jobs.get(address);
    if (!job) throw new Error(`Unexpected request: ${request.url}`);
    return answer(job.page);
  };

  private writeSitemap(): string {
    const urls = [...this.jobs].map(
      ([address, { lastmod }]) =>
        `<url><loc>${SITE}/trabajo/${address}</loc><lastmod>${lastmod}</lastmod></url>`,
    );
    return sitemapOf(...urls);
  }
}

export function sitemapOf(...urls: string[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`;
}

function answer(content: string | number | Error): Response {
  if (content instanceof Error) throw content;
  return typeof content === 'number'
    ? new Response('', { status: content })
    : new Response(content);
}
