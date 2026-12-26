import { z } from 'zod';
import { bolivianDay } from '../bolivian-day.js';

const text = z.string().nullish();

/** The fields job-radar uses of the public list of a company. */
export const workableAccountSchema = z.object({
  name: z.string().min(1),
  jobs: z.array(
    z.object({
      title: z.string().min(1),
      shortcode: z.string().min(1),
      url: z.url({ protocol: /^https$/ }),
      telecommuting: z.boolean(),
      published_on: bolivianDay,
      description: z.string(),
      locations: z.array(
        z.object({
          country: text,
          countryCode: z
            .string()
            .regex(/^[A-Z]{2}$/)
            .nullish(),
          city: text,
          hidden: z.boolean().optional(),
        }),
      ),
    }),
  ),
});

export type WorkableAccount = z.infer<typeof workableAccountSchema>;
export type WorkableJob = WorkableAccount['jobs'][number];
