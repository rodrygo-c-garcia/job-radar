import { load } from 'cheerio';
import { z } from 'zod';

/** With its zone: without it, the day could be another one. */
const date = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value));

/** The fields job-radar uses of a schema.org JobPosting. Zod drops the rest. */
const jobPostingSchema = z.object({
  '@type': z.literal('JobPosting'),
  title: z.string().min(1),
  description: z.string(),
  datePosted: date,
  validThrough: date.optional(),
  hiringOrganization: z.object({ name: z.string().optional() }).optional(),
  jobLocationType: z.string().optional(),
  jobLocation: z
    .object({
      address: z.object({
        addressLocality: z.string().optional(),
        addressCountry: z.string().optional(),
      }),
    })
    .optional(),
});

export type JobPosting = z.infer<typeof jobPostingSchema>;

/** The posting that a job page has for search engines. Null without one. */
export function readJobPosting(html: string): JobPosting | null {
  const $ = load(html);
  for (const script of $('script[type="application/ld+json"]').toArray()) {
    const posting = jobPostingSchema.safeParse(parseJson($(script).text()));
    if (posting.success) return posting.data;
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
