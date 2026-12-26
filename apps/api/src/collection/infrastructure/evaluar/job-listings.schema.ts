import { z } from 'zod';

const rendered = z.object({ rendered: z.string() });
const flag = z.literal([0, 1]).transform((value) => value === 1);

/**
 * The fields job-radar uses. Zod drops the rest, which matters for
 * `meta._application`: it holds the recruiter's contact.
 */
export const jobListingsSchema = z.array(
  z.object({
    id: z.int(),
    // WordPress sends it in UTC but without a zone.
    date_gmt: z
      .string()
      .transform((value) => new Date(`${value}Z`))
      .pipe(z.date()),
    link: z.url({ protocol: /^https?$/ }),
    title: rendered,
    content: rendered,
    meta: z.object({
      _company_name: z.string(),
      _job_location: z.string(),
      _filled: flag,
      _remote_position: flag,
    }),
  }),
);

export type JobListing = z.infer<typeof jobListingsSchema>[number];
