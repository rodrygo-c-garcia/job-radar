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

const CHECK_KEY = 'Check GEMINI_API_KEY';
const CHECK_PROJECT = 'Check GEMINI_API_KEY and its project';
const CHECK_BILLING = 'Check the credits and the billing of Google';
const CHECK_MODEL = 'Check GEMINI_MODEL';
const WRONG_REQUEST = 'The request is wrong';

/** Codes of what fails for every opening until somebody acts. */
const SETTINGS_ADVICE = new Map([
  ['authentication', CHECK_KEY],
  ['unauthenticated', CHECK_KEY],
  ['api_key_invalid', CHECK_KEY],
  ['permission_denied', CHECK_PROJECT],
  ['access_denied', CHECK_PROJECT],
  ['payment_required', CHECK_BILLING],
  ['failed_precondition', CHECK_BILLING],
  ['model_not_found', CHECK_MODEL],
  ['not_found', CHECK_MODEL],
  ['invalid_request', WRONG_REQUEST],
  ['invalid_argument', WRONG_REQUEST],
  ['parameter_unknown', WRONG_REQUEST],
]);

const STATUS_ADVICE = new Map([
  [401, CHECK_KEY],
  [402, CHECK_BILLING],
  [403, CHECK_PROJECT],
  [404, CHECK_MODEL],
]);

interface GoogleError {
  /** Its codes as `api_key_invalid`, the most exact one first. */
  codes: string[];
  /** The HTTP status, when its code is a number. */
  status?: number;
}

/**
 * The Interactions API gives a text as code. What Google checks before it, such
 * as the key, gives a number, with a status and the reasons in the details.
 */
const errorSchema = z
  .object({
    code: z.union([z.string(), z.number()]).optional(),
    status: z.string().optional(),
    details: z.array(z.unknown()).catch([]),
  })
  .transform(({ code, status, details }): GoogleError => {
    const reasons = details.map(
      (detail) => reasonSchema.safeParse(detail).data?.reason,
    );
    return {
      codes: [...reasons, code, status].flatMap(toCode),
      ...(typeof code === 'number' && { status: code }),
    };
  });

const reasonSchema = z.object({ reason: z.string() });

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
  content: z.array(z.unknown()),
});

const textSchema = z.object({ type: z.literal('text'), text: z.string() });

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
      ...interactionFailure(interaction.data.status, error),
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
  // An empty body, or a page of a proxy.
  if (answer === undefined) return notFromGemini(status);
  const error = httpErrorSchema.safeParse(
    Array.isArray(answer) ? answer[0] : answer,
  ).data?.error;
  if (!error && ![401, 402, 403].includes(status)) return notFromGemini(status);
  const codes = error?.codes ?? [];
  return toFailure(
    status,
    codes,
    `Gemini answered HTTP ${status}${inBrackets(codes[0])}`,
  );
}

function interactionFailure(
  status: string,
  error: GoogleError | undefined,
): ReadingResult {
  const code = status === 'failed' ? error?.codes[0] : undefined;
  const reason = `Gemini did not complete the answer${inBrackets(code ?? toCode(status)[0])}`;
  // Incomplete: the same request would reach the same limit, and be paid again.
  if (status !== 'failed') return failed('invalid', reason);
  return toFailure(error?.status ?? 500, error?.codes ?? [], reason);
}

/** The codes decide before the HTTP status, which can be more general. */
function toFailure(
  status: number,
  codes: readonly string[],
  reason: string,
): ReadingResult {
  const blocked = codes.find((code) => REFUSED_CODES.has(code));
  if (blocked) {
    return failed('refused', `Gemini blocked the content (${blocked})`);
  }
  // Only this opening is too long.
  if (status === 413 || codes.includes('content_too_large')) {
    return failed('invalid', reason);
  }
  const advice =
    codes.map((code) => SETTINGS_ADVICE.get(code)).find(Boolean) ??
    STATUS_ADVICE.get(status);
  if (advice) return failed('settings', `${reason}. ${advice}`);
  if (status < 400 || status >= 500 || [408, 409, 429, 499].includes(status)) {
    return failed('temporary', reason);
  }
  return failed('settings', `${reason}. ${WRONG_REQUEST}`);
}

function notFromGemini(status: number): ReadingResult {
  return failed('temporary', `HTTP ${status} is not an answer of Gemini`);
}

/** Only a word such as `api_error`: anything else could be a private text. */
function toCode(value: unknown): string[] {
  return typeof value === 'string' &&
    /^([a-z_]{1,40}|[A-Z_]{1,40})$/.test(value)
    ? [value.toLowerCase()]
    : [];
}

function inBrackets(code: string | undefined): string {
  return code ? ` (${code})` : '';
}

function textOf(steps: readonly unknown[]): string {
  return steps
    .flatMap((step) => outputStepSchema.safeParse(step).data?.content ?? [])
    .map((content) => textSchema.safeParse(content).data?.text ?? '')
    .join('');
}

function toReading(text: string): ReadingResult {
  if (!text) return failed('invalid', 'The answer of Gemini has no text');
  const answer = parseJson(text, withoutRefusedCharacters);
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
function parseJson(
  text: string,
  change?: (key: string, value: unknown) => unknown,
): unknown {
  try {
    return JSON.parse(text, change);
  } catch {
    return undefined;
  }
}

/** PostgreSQL has no NUL character nor half characters in its `jsonb`. */
function withoutRefusedCharacters(_: string, value: unknown): unknown {
  return typeof value === 'string'
    ? value.replaceAll('\0', '').replace(/\p{Surrogate}/gu, '\ufffd')
    : value;
}
