import { z } from 'zod';
import type { PortfolioCaseSource } from '../../domain/candidate-profile.js';
import { describeWrongShape } from '../json-profile.reader.js';

/** The files of the portfolio, from its folder. */
export const CV_FILE = 'cv/data/es.json';
export const CASES_FILE = 'src/data/cases.ts';
export const SITE_FILE = 'astro.config.mjs';

// Only what can be copied. Zod drops the rest, such as the name and the contact
// of the CV, so a new field of the portfolio is not copied until it is added
// here. Whether a text can be sent is not decided here: the API has those rules.

const text = z.string();
const texts = z.array(text);

const cvCopySchema = z.object({
  lang: text,
  headline: text,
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
  languages: texts,
});

export type CvCopy = z.infer<typeof cvCopySchema>;

const casesSchema = z.object({
  cases: z
    .array(
      z.object({
        slug: text,
        name: text,
        year: text,
        stack: texts,
        stackFuture: texts.default([]),
        text: z.object({
          es: z.object({
            status: text,
            role: text,
            summary: text,
            problem: text,
            decisions: z.array(
              z.object({ pattern: text, quote: text, why: text.optional() }),
            ),
            testing: text.nullable().default(null),
            contribution: texts,
            outcome: text,
            lessons: text,
          }),
        }),
      }),
    )
    // Without them the copy would lose every project.
    .min(1),
});

/** The texts stay as they are, also with their highlights. */
export function copyCv(source: unknown): CvCopy {
  return check(CV_FILE, cvCopySchema, source);
}

export function copyCases(
  source: unknown,
  site: string,
): PortfolioCaseSource[] {
  const { cases } = check(CASES_FILE, casesSchema, { cases: source });
  return cases.map(({ slug, name, year, stack, stackFuture, text: { es } }) =>
    withoutHighlights({
      name,
      year,
      // The page of the case: not every project has a public site.
      url: `${site}/work/${slug}/`,
      status: es.status,
      role: es.role,
      stack,
      planned: stackFuture,
      summary: es.summary,
      problem: es.problem,
      decisions: es.decisions,
      testing: es.testing,
      contribution: es.contribution,
      outcome: es.outcome,
      lessons: es.lessons,
    }),
  );
}

/**
 * The address of the portfolio, without its last slash. It is read as text
 * because the file needs the packages of the portfolio to run.
 */
export function readSite(config: string): string {
  const [, site] =
    /^[^/\n]*\bsite:\s*(?:"|')(https?:\/\/[^"'\s]+)/m.exec(config) ?? [];
  if (!site) throw new Error(`${SITE_FILE}: it has no line with the site`);
  return site.replace(/\/+$/, '');
}

function check<T>(file: string, schema: z.ZodType<T>, source: unknown): T {
  const result = schema.safeParse(source);
  if (result.success) return result.data;
  throw new Error(`${file}: ${describeWrongShape(result.error)}`);
}

/** The portfolio marks what it highlights as **this**, in any text. */
function withoutHighlights<T>(value: T): T {
  return JSON.parse(JSON.stringify(value), (_, item: unknown) =>
    typeof item === 'string' ? item.replace(/\*\*([^*]+)\*\*/g, '$1') : item,
  ) as T;
}
