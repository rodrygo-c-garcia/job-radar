import { z } from 'zod';

/** A relation comes with its name only when the request expands it. */
const named = z.object({
  id: z.string().min(1),
  attributes: z.object({ name: z.string().min(1) }),
});

const oneNamed = z.object({ data: named.nullable() });
const severalNamed = z.object({ data: z.array(named) });
const html = z.string().nullish();
const salary = z.number().nullish();

/** The fields job-radar uses of a page of a category. */
export const getOnBrdPageSchema = z.object({
  data: z.array(
    z.object({
      id: z.string().min(1),
      attributes: z.object({
        title: z.string().min(1),
        description: html,
        functions: html,
        desirable: html,
        benefits: html,
        remote_modality: z.enum([
          'fully_remote',
          'remote_local',
          'hybrid',
          'no_remote',
        ]),
        /** The ones of its offices, in English, or only "Remote". */
        countries: z.array(z.string()),
        /** With `es`, `en` or `lang_not_specified`. */
        lang: z.string(),
        /** In USD for each month. */
        min_salary: salary,
        max_salary: salary,
        published_at: z
          .int()
          .positive()
          .transform((seconds) => new Date(seconds * 1000)),
        location_regions: severalNamed,
        location_tenants: severalNamed,
        location_cities: z.object({
          data: z.array(
            z.object({
              attributes: z.object({
                name: z.string().min(1),
                country: z.string().nullish(),
              }),
            }),
          ),
        }),
        seniority: oneNamed,
        modality: oneNamed,
        tags: severalNamed,
        company: z.object({
          data: z.object({
            attributes: z.object({
              name: z.string().min(1),
              country: z.string().regex(/^[A-Z]{2}$/),
            }),
          }),
        }),
      }),
      links: z.object({ public_url: z.url({ protocol: /^https$/ }) }),
    }),
  ),
  meta: z.object({ page: z.int(), total_pages: z.int() }),
});

export type GetOnBrdPage = z.infer<typeof getOnBrdPageSchema>;
export type GetOnBrdJob = GetOnBrdPage['data'][number];
export type GetOnBrdAttributes = GetOnBrdJob['attributes'];
