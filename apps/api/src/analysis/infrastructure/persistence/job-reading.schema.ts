import { z } from 'zod';
import {
  FROM_BOLIVIA,
  JOB_LEVELS,
  JOB_ROLES,
  REQUIREMENT_IMPORTANCES,
  REQUIREMENT_KINDS,
  REQUIREMENT_STATUSES,
  type JobReading,
  WORK_MODES,
} from '../../domain/job-reading.js';

const workplaceSchema = z.object({
  mode: z.enum(WORK_MODES),
  fromBolivia: z.enum(FROM_BOLIVIA),
  evidence: z.string(),
});

/** The shape that is asked for: what the AI must answer. */
export const jobAnswerSchema = z.object({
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
  workplace: workplaceSchema,
  reason: z.string(),
  warnings: z.array(z.string()),
  cvHighlights: z.array(z.string()),
  bestCase: z.string().nullable(),
});

/** The shape of a stored one. The old ones do not say the workplace. */
export const jobReadingSchema: z.ZodType<JobReading> = jobAnswerSchema.extend({
  workplace: workplaceSchema.nullable().default(null),
});
