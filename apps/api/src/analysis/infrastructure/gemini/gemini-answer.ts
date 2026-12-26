import { z } from 'zod';
import type {
  ReadingFailureKind,
  ReadingResult,
  TokenUsage,
} from '../../application/ports/job-reader.port.js';
import { jobReadingSchema } from '../persistence/job-reading.schema.js';

/** The problems of a wrong answer that its reason has. */
const MAX_PROBLEMS = 5;

/** Codes of the blocked content. They decide whatever the HTTP status is. */
const REFUSED_CODES = new Set([
  'safety',
  'recitation',
  'language',
  'prohibited_content',
  'spii',
  'blocklist',
]);

const errorSchema = z.object({ code: z.string() });

const httpErrorSchema = z.object({ error: errorSchema });

const usageSchema = z
  .object({
    total_input_tokens: z.number(),
    total_output_tokens: z.number(),
    total_thought_tokens: z.number().default(0),
  })
  .transform((usage): TokenUsage => ({
    input: usage.total_input_tokens,
    output: usage.total_output_tokens,
    thought: usage.total_thought_tokens,
  }));

const interactionSchema = z.object({
  status: z.string(),
  // The other steps, such as what it thought, have other shapes.
  steps: z.array(z.unknown()).default([]),
  usage: usageSchema.nullable().catch(null),
  error: errorSchema.optional().catch(undefined),
});

const outputStepSchema = z.object({
  type: z.literal('model_output'),
  content: z.array(z.object({ type: z.literal('text'), text: z.string() })),
});

/**
 * Understands an answer of the Interactions API. A reason has only statuses,
 * codes and names of fields: the messages of Google can quote the request.
 */
export function toReadingResult(status: number, body: string): ReadingResult {
  const answer = parseJson(body);
  if (status !== 200) return httpFailure(status, answer);
  // A page of a proxy, or half an answer.
  if (answer === undefined) return notFromGemini(status);

  const interaction = interactionSchema.safeParse(answer);
  if (!interaction.success) {
    return failed('invalid', 'The answer of Gemini has an unknown shape');
  }
  const { usage, error, steps } = interaction.data;
  if (interaction.data.status !== 'completed') {
    return {
      ...interactionFailure(interaction.data.status, error?.code),
      tokens: usage,
    };
  }
  return { ...toReading(textOf(steps)), tokens: usage };
}

export function failed(
  kind: ReadingFailureKind,
  reason: string,
): ReadingResult {
  return { status: 'failed', kind, reason, tokens: null };
}

function httpFailure(status: number, answer: unknown): ReadingResult {
  const code = httpErrorSchema.safeParse(answer).data?.error.code;
  if (code === undefined) return notFromGemini(status);
  if (REFUSED_CODES.has(code)) return refused(code);

  const reason = `Gemini answered HTTP ${status}${inBrackets(code)}`;
  // Only this opening is too long.
  if (status === 413) return failed('invalid', reason);
  if (status < 400 || status >= 500 || [408, 409, 429, 499].includes(status)) {
    return failed('temporary', reason);
  }
  return failed('settings', `${reason}. ${adviceFor(status, code)}`);
}

function adviceFor(status: number, code: string): string {
  if (status === 401) return 'Check GEMINI_API_KEY';
  if (status === 403) return 'Check GEMINI_API_KEY and its project';
  if (status === 404) return 'Check GEMINI_MODEL';
  if (status === 402 || code === 'failed_precondition') {
    return 'Check the credits and the billing of Google';
  }
  return 'The request is wrong';
}

function interactionFailure(status: string, code = ''): ReadingResult {
  if (status === 'failed' && REFUSED_CODES.has(code)) return refused(code);
  return failed(
    // Incomplete: it reached the maximum of tokens, for example.
    status === 'failed' || status === 'incomplete' ? 'temporary' : 'invalid',
    `Gemini did not complete the answer${inBrackets(status)}`,
  );
}

function refused(code: string): ReadingResult {
  return failed('refused', `Gemini blocked the content (${code})`);
}

function notFromGemini(status: number): ReadingResult {
  return failed('temporary', `HTTP ${status} is not an answer of Gemini`);
}

/** Only a word such as `api_error`: anything else could be a private text. */
function inBrackets(code: string): string {
  return /^[a-z_]{1,40}$/.test(code) ? ` (${code})` : '';
}

function textOf(steps: readonly unknown[]): string {
  return steps
    .flatMap((step) => outputStepSchema.safeParse(step).data?.content ?? [])
    .map(({ text }) => text)
    .join('');
}

function toReading(text: string): ReadingResult {
  if (!text) return failed('invalid', 'The answer of Gemini has no text');
  const answer = parseJson(text);
  if (answer === undefined) return notAReading('it is not JSON');
  const { data, error } = jobReadingSchema.safeParse(answer);
  if (data) return { status: 'read', reading: data, tokens: null };
  // The messages of Zod say what was expected, and not the value.
  return notAReading(
    error.issues
      .slice(0, MAX_PROBLEMS)
      .map(({ path, message }) => `${path.join('.') || 'all'}: ${message}`)
      .join('; '),
  );
}

function notAReading(problem: string): ReadingResult {
  return failed('invalid', `The answer of Gemini is not a reading: ${problem}`);
}

/** Undefined when it is not JSON. The original error quotes the text. */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
