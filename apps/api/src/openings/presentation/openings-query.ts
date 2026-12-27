import { z } from 'zod';
import { MARK_STATUSES } from '../domain/opening-mark.js';
import { OPENING_TOPICS } from '../domain/opening-topic.js';

// Everything in a URL is text. A repeated parameter arrives as a list.

const wholeNumber = z
  .string()
  .regex(/^\d+$/, 'Must be a whole number')
  .transform(Number)
  .pipe(z.int());

/** `topic=qa,data` and `topic=qa&topic=data` mean the same. */
const topics = z.preprocess(
  (value) => (typeof value === 'string' ? value.split(',') : value),
  z.array(z.enum(OPENING_TOPICS)),
);

/** As `topic`. */
const marks = z.preprocess(
  (value) => (typeof value === 'string' ? value.split(',') : value),
  z.array(z.enum(MARK_STATUSES)),
);

// PostgreSQL has no zero character in its texts and no year 0.
const city = z
  .string()
  .trim()
  // The search ignores the accents, and an empty text is in every place.
  .refine(
    (text) =>
      text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim(),
    'Must not be empty, nor only accents',
  )
  .refine((text) => !text.includes('\0'), 'Must not have a zero character');
const day = z.iso
  .date('Must be a date as YYYY-MM-DD')
  .refine((date) => !date.startsWith('0000'), 'Must be after the year 0');

/** Query of `GET /openings`. Rejects the parameters it does not know. */
export const openingsQuerySchema = z
  .strictObject({
    topic: topics.optional(),
    mark: marks.optional(),
    city: city.optional(),
    status: z.enum(['open', 'closed', 'all']).default('open'),
    from: day.optional(),
    to: day.optional(),
    limit: wholeNumber.pipe(z.number().min(1).max(100)).default(50),
    offset: wholeNumber.default(0),
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    path: ['from'],
    message: 'Must not be after to',
  });

export type OpeningsQuery = z.infer<typeof openingsQuerySchema>;

/** An object, and not only the id, so that an error names it. */
export const openingParamsSchema = z.object({ id: wholeNumber });

export type OpeningParams = z.infer<typeof openingParamsSchema>;
