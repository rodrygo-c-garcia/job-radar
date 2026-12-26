import { z } from 'zod';
import type {
  CvSource,
  PortfolioCaseSource,
  ProfileSource,
} from '../domain/candidate-profile.js';

// Only the fields that are used. Zod drops the rest, such as the notes, so a
// new field of a file is not sent until it is added here.

const text = z.string().trim().min(1);
const texts = z.array(text);

export const profileSchema: z.ZodType<ProfileSource> = z.object({
  target: text,
  yearsOfExperience: z.number().min(0).max(60),
  degree: text,
  cities: texts,
  modalities: texts,
  strong: texts,
  domain: texts,
  alsoUsed: texts,
  familiarOnly: texts,
  notConfirmed: texts,
  limits: texts,
  neverSend: texts.optional(),
  languages: z.object({ spanish: text, english: text }),
});

export const cvSchema: z.ZodType<CvSource> = z.object({
  experience: z.array(
    z.object({
      role: text,
      company: text,
      dates: text,
      stack: text,
      bullets: texts,
    }),
  ),
  education: z.array(z.object({ title: text, institution: text, dates: text })),
  skills: z.array(z.object({ label: text, value: text })),
});

const caseSchema: z.ZodType<PortfolioCaseSource> = z.object({
  name: text,
  year: text,
  url: z.url({ protocol: /^https?$/ }),
  status: text,
  role: text,
  stack: texts,
  planned: texts,
  summary: text,
  problem: text,
  decisions: z.array(
    z.object({ pattern: text, quote: text, why: text.optional() }),
  ),
  testing: text.nullable(),
  contribution: texts,
  outcome: text,
  lessons: text,
});

export const portfolioSchema = z.object({ cases: z.array(caseSchema) });
