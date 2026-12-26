import { z } from 'zod';
import { rendered, wordPressDate } from '../wordpress-list.js';

/** The fields job-radar uses of the jobs of Datec. Zod drops the rest. */
export const careersSchema = z.array(
  z.object({
    id: z.int(),
    date_gmt: wordPressDate,
    modified_gmt: wordPressDate,
    link: z.url({ protocol: /^https$/, hostname: /^www\.datec\.com\.bo$/ }),
    title: rendered,
    content: rendered,
  }),
);

export type Career = z.infer<typeof careersSchema>[number];
