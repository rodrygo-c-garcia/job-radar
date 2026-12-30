import { z } from 'zod';

const text = z.string().nullish();
const countryCode = z.string().regex(/^[A-Z]{2}$/);

/** "2026-12-02 15:03:16 UTC". */
const moment = z
  .string()
  .transform((value) => value.replace(/^(\S+) (\S+) UTC$/, '$1T$2Z'))
  .pipe(z.iso.datetime({ offset: true }))
  .transform((value) => new Date(value));

/** A day is whole, in Bolivia. */
const lastMoment = z.union([
  moment,
  z.iso.date().transform((day) => new Date(`${day}T23:59:59-04:00`)),
]);

/**
 * The fields job-radar uses of the public list of a company. It also has
 * `mailbox_email`, which is never read.
 */
export const recruiteeOffersSchema = z.object({
  offers: z.array(
    z.object({
      id: z.int(),
      title: z.string().min(1),
      company_name: z.string().min(1),
      careers_url: z.url({ protocol: /^https$/ }),
      status: z.string(),
      remote: z.boolean(),
      hybrid: z.boolean(),
      on_site: z.boolean(),
      /** The one of its first place. */
      country_code: countryCode,
      locations: z.array(
        z.object({
          city: text,
          country: text,
          country_code: countryCode.nullish(),
        }),
      ),
      description: text,
      requirements: text,
      published_at: moment,
      close_at: lastMoment.nullish(),
    }),
  ),
});

export type RecruiteeOffer = z.infer<
  typeof recruiteeOffersSchema
>['offers'][number];
