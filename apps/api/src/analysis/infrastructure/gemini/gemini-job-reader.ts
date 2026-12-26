import { z } from 'zod';
import type {
  JobReader,
  ReadingResult,
} from '../../application/ports/job-reader.port.js';
import type { CandidateProfile } from '../../domain/candidate-profile.js';
import type { OpeningContent } from '../../domain/opening-content.js';
import { failed, toReadingResult } from './gemini-answer.js';
import { toGeminiRequest } from './gemini-request.js';

const ADDRESS = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const API_REVISION = '2026-05-20';
const TIMEOUT_MS = 60_000;

/** What a header can have. Without this, `fetch` fails as if it was the network. */
const KEY_SHAPE = /^[\x21-\x7e]+$/;

export interface GeminiSettings {
  apiKey: string;
  model: string;
}

export interface GeminiJobReaderOptions {
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Asks Gemini to compare one opening with the profile, in one request. An error
 * of `fetch` can have the key, so no original error goes out of here.
 */
export class GeminiJobReader implements JobReader {
  readonly model: string;
  private readonly apiKey: string;
  private readonly fetch: typeof fetch;
  private readonly timeoutMs: number;

  constructor(
    { apiKey, model }: GeminiSettings,
    options: GeminiJobReaderOptions = {},
  ) {
    this.apiKey = apiKey;
    this.model = model;
    this.fetch = options.fetch ?? fetch;
    this.timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
  }

  async read(
    opening: OpeningContent,
    profile: CandidateProfile,
    stop?: AbortSignal,
  ): Promise<ReadingResult> {
    if (!KEY_SHAPE.test(this.apiKey)) {
      return failed(
        'settings',
        'The key of Gemini has characters that no key has. Check GEMINI_API_KEY',
      );
    }
    const body = JSON.stringify(toGeminiRequest(this.model, opening, profile));
    const timeout = AbortSignal.timeout(this.timeoutMs);
    let status: number;
    let answer: string;
    try {
      const response = await this.fetch(ADDRESS, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.apiKey,
          'Api-Revision': API_REVISION,
        },
        body,
        // Another address would get the key and the profile.
        redirect: 'error',
        signal: stop ? AbortSignal.any([stop, timeout]) : timeout,
      });
      status = response.status;
      // The timeout also covers the body.
      answer = await response.text();
    } catch (error) {
      if (stop?.aborted) {
        return failed('temporary', 'The request to Gemini was stopped');
      }
      return networkFailure(error);
    }
    return toReadingResult(status, answer);
  }
}

/** Only the kind of error: its message may have the key. */
function networkFailure(error: unknown): ReadingResult {
  if (error instanceof Error && error.name === 'TimeoutError') {
    return failed('temporary', 'Gemini did not answer in time');
  }
  const code = codeOf(error);
  return failed(
    'temporary',
    `Gemini could not be reached${code ? ` (${code})` : ''}`,
  );
}

/** Such as ENOTFOUND, from the network error that `fetch` keeps as cause. */
function codeOf(error: unknown): string | null {
  const parsed = z
    .object({ cause: z.object({ code: z.string().regex(/^[A-Z][A-Z\d_]*$/) }) })
    .safeParse(error);
  return parsed.data?.cause.code ?? null;
}
