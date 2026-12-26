import { z } from 'zod';
import { SourceReadError } from '../application/ports/job-source.port.js';
import { messageOf } from './job-pages.js';
import type { SiteClient } from './site-client.js';

const PAGE_SIZE = 100;

/** WordPress sends its dates in UTC but without a zone. */
export const wordPressDate = z
  .string()
  .transform((value) => new Date(`${value}Z`))
  .pipe(z.date());

/** A text of WordPress, as HTML. */
export const rendered = z.object({ rendered: z.string() });

export interface WordPressListOptions<Item extends { id: number }> {
  sourceId: string;
  site: SiteClient;
  /** Without its parameters. */
  url: string;
  schema: z.ZodType<Item[]>;
}

interface ListPage<Item> {
  items: Item[];
  total: number;
  pages: number;
}

/** Every item of a list of the WordPress API of a site. */
export class WordPressList<Item extends { id: number }> {
  constructor(private readonly options: WordPressListOptions<Item>) {}

  async read(signal?: AbortSignal): Promise<Item[]> {
    const first = await this.readPage(1, signal);
    const items = [...first.items];
    for (let page = 2; page <= first.pages; page++) {
      await this.options.site.pause(signal);
      items.push(...(await this.readPage(page, signal)).items);
    }

    // If the list changes while it is read, an item can repeat and hide
    // another one, so count each id once.
    const unique = new Map(items.map((item) => [item.id, item]));
    if (unique.size < first.total) {
      throw new SourceReadError(
        this.options.sourceId,
        `incomplete read, got ${unique.size} of ${first.total} openings`,
      );
    }
    return [...unique.values()];
  }

  private async readPage(
    page: number,
    signal?: AbortSignal,
  ): Promise<ListPage<Item>> {
    const { response, body } = await this.request(page, signal);
    if (response.status !== 200) {
      throw this.pageError(page, `answered HTTP ${response.status}`);
    }

    const items = this.options.schema.safeParse(this.parseJson(page, body));
    if (!items.success) {
      throw this.pageError(
        page,
        `has an unexpected shape:\n${z.prettifyError(items.error)}`,
      );
    }
    return {
      items: items.data,
      total: this.readCount(page, response, 'X-WP-Total'),
      pages: this.readCount(page, response, 'X-WP-TotalPages'),
    };
  }

  private async request(page: number, signal?: AbortSignal) {
    const { site, url } = this.options;
    try {
      return await site.get(`${url}?per_page=${PAGE_SIZE}&page=${page}`, {
        signal,
      });
    } catch (cause) {
      throw this.pageError(page, `could not be read: ${messageOf(cause)}`, {
        cause,
      });
    }
  }

  private parseJson(page: number, body: string): unknown {
    try {
      return JSON.parse(body);
    } catch {
      // The original error quotes the body, which may hold a recruiter contact.
      throw this.pageError(page, 'is not valid JSON');
    }
  }

  private readCount(page: number, response: Response, name: string): number {
    const value = response.headers.get(name);
    if (!value || !/^\d+$/.test(value)) {
      throw this.pageError(page, `has no valid ${name} header`);
    }
    return Number(value);
  }

  private pageError(page: number, reason: string, options?: ErrorOptions) {
    return new SourceReadError(
      this.options.sourceId,
      `page ${page} ${reason}`,
      options,
    );
  }
}
