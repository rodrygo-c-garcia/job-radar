import { load } from 'cheerio';
import type { z } from 'zod';

/**
 * The first data for search engines (JSON-LD) of a page that has the expected
 * shape. Null without one.
 */
export function readJsonLd<T>(html: string, schema: z.ZodType<T>): T | null {
  const $ = load(html);
  for (const script of $('script[type="application/ld+json"]').toArray()) {
    const data = schema.safeParse(parseJson($(script).text()));
    if (data.success) return data.data;
  }
  return null;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
