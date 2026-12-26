import { z } from 'zod';
import {
  JOB_LEVELS,
  JOB_ROLES,
  REQUIREMENT_IMPORTANCES,
  REQUIREMENT_KINDS,
  REQUIREMENT_STATUSES,
  type JobReading,
} from '../../domain/job-reading.js';

/** The shape of a stored reading. */
export const jobReadingSchema: z.ZodType<JobReading> = z.object({
  requirements: z.array(
    z.object({
      text: z.string(),
      kind: z.enum(REQUIREMENT_KINDS),
      importance: z.enum(REQUIREMENT_IMPORTANCES),
      isMain: z.boolean(),
      status: z.enum(REQUIREMENT_STATUSES),
      evidence: z.string(),
    }),
  ),
  role: z.enum(JOB_ROLES),
  level: z.enum(JOB_LEVELS),
  yearsRequired: z.number().nullable(),
  isPaid: z.boolean().nullable(),
  reason: z.string(),
  warnings: z.array(z.string()),
  cvHighlights: z.array(z.string()),
  bestCase: z.string().nullable(),
});
