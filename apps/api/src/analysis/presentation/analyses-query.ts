import { z } from 'zod';
import { MARK_STATUSES } from '../../openings/application/opening-mark.js';
import { MATCH_LEVELS } from '../domain/match-score.js';

// Everything in a URL is text. A repeated parameter arrives as a list.

const wholeNumber = z
  .string()
  .regex(/^\d+$/, 'Must be a whole number')
  .transform(Number)
  .pipe(z.int());

/** `level=apply,try` and `level=apply&level=try` mean the same. */
const levels = z.preprocess(
  (value) => (typeof value === 'string' ? value.split(',') : value),
  z.array(z.enum(MATCH_LEVELS)),
);

/** As `level`. */
const marks = z.preprocess(
  (value) => (typeof value === 'string' ? value.split(',') : value),
  z.array(z.enum(MARK_STATUSES)),
);

/** Query of `GET /analyses`. Rejects the parameters it does not know. */
export const analysesQuerySchema = z.strictObject({
  level: levels.optional(),
  mark: marks.optional(),
  /** Of the opening. */
  status: z.enum(['open', 'closed', 'all']).default('open'),
  limit: wholeNumber.pipe(z.number().min(1).max(100)).default(50),
  offset: wholeNumber.default(0),
});

export type AnalysesQuery = z.infer<typeof analysesQuerySchema>;

/** An object, and not only the id, so that an error names it. */
export const analysisParamsSchema = z.object({ openingId: wholeNumber });

export type AnalysisParams = z.infer<typeof analysisParamsSchema>;
