import { z } from 'zod';
import { MARK_STATUSES, MAX_REASON_LENGTH } from '../domain/opening-mark.js';

/** Without a text there is no reason, as when it is not sent. */
const reason = z
  .string()
  .trim()
  .max(MAX_REASON_LENGTH)
  // PostgreSQL has no zero character in its texts.
  .refine((text) => !text.includes('\0'), 'Must not have a zero character')
  .nullish()
  .transform((text) => text || null);

/** Body of `PUT /openings/:id/mark`. Rejects the fields it does not know. */
export const markRequestSchema = z
  .strictObject({ status: z.enum(MARK_STATUSES), reason })
  .refine((mark) => mark.reason === null || mark.status === 'discarded', {
    path: ['reason'],
    message: 'Only a discarded opening has a reason',
  });

export type MarkRequest = z.infer<typeof markRequestSchema>;
