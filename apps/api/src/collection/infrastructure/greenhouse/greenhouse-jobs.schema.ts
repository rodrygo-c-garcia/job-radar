import { load } from 'cheerio';
import { z } from 'zod';

const date = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value));

/** The fields job-radar uses of the public board of a company. */
export const greenhouseBoardSchema = z.object({
  jobs: z.array(
    z.object({
      id: z.int(),
      title: z.string().min(1),
      company_name: z.string().min(1),
      absolute_url: z.url({ protocol: /^https$/ }),
      location: z.object({ name: z.string() }),
      // HTML that is escaped once more.
      content: z.string().transform((html) => load(html, null, false).text()),
      /** `updated_at` moves with every edition. */
      first_published: date.nullish(),
      updated_at: date,
    }),
  ),
  meta: z.object({ total: z.int() }),
});

export type GreenhouseBoard = z.infer<typeof greenhouseBoardSchema>;
export type GreenhouseJob = GreenhouseBoard['jobs'][number];
