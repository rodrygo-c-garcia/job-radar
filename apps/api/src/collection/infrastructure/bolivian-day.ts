import { z } from 'zod';

/**
 * A date without its time, as 2026-12-08, from its start in Bolivia. Read as
 * UTC, it would be shown as the day before.
 */
export const bolivianDay = z.iso
  .date()
  .transform((day) => new Date(`${day}T00:00:00-04:00`));
