import { z } from 'zod';

const amount = z.number().nullable();

/**
 * The fields job-radar uses of a page of the search. `pubDate` is not one of
 * them: it is the last update, and not when the job was published.
 */
export const himalayasPageSchema = z.object({
  /** How many jobs there are before this page. */
  offset: z.int(),
  /** An estimate, which can be of the day before. */
  totalCount: z.int().nonnegative(),
  jobs: z.array(
    z.object({
      /** What identifies it. */
      guid: z.string().min(1),
      title: z.string().min(1),
      companyName: z.string().min(1),
      companySlug: z.string().min(1),
      /** Such as "Full Time". */
      employmentType: z.string(),
      seniority: z.array(z.string()),
      minSalary: amount,
      maxSalary: amount,
      currency: z.string().nullable(),
      /** Such as "monthly". */
      salaryPeriod: z.string(),
      /** Countries, by their names in English. Empty for all the world. */
      locationRestrictions: z.array(z.string()),
      description: z.string(),
      /** The last moment in its list, and not the one to apply. */
      expiryDate: z
        .int()
        .positive()
        .transform((seconds) => new Date(seconds * 1000)),
      applicationLink: z.url({
        protocol: /^https$/,
        hostname: /^himalayas\.app$/,
      }),
    }),
  ),
});

export type HimalayasPage = z.infer<typeof himalayasPageSchema>;
export type HimalayasJob = HimalayasPage['jobs'][number];
