import { setTimeout as wait } from 'node:timers/promises';

const USER_AGENT =
  'job-radar/0.1 (personal job alerts; +https://github.com/rodrygo-c-garcia/job-radar)';
const PAUSE_MS = 2_000;
const TIMEOUT_MS = 30_000;

export interface SiteClientOptions {
  fetch?: typeof fetch;
  pause?: (ms: number, signal?: AbortSignal) => Promise<unknown>;
  timeoutMs?: number;
}

export interface SiteResponse {
  response: Response;
  body: string;
}

/** How every source visits its site: it says who it is and does not hurry. */
export class SiteClient {
  private readonly fetch: typeof fetch;
  private readonly wait: (ms: number, signal?: AbortSignal) => Promise<unknown>;
  private readonly timeoutMs: number;

  constructor(options: SiteClientOptions = {}) {
    this.fetch = options.fetch ?? fetch;
    this.wait =
      options.pause ?? ((ms, signal) => wait(ms, undefined, { signal }));
    this.timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
  }

  /** Between two requests to the same site. */
  async pause(signal?: AbortSignal): Promise<void> {
    await this.wait(PAUSE_MS, signal);
  }

  /** Rejects without an answer. An error status is an answer. */
  async get(
    url: string,
    { signal, redirect }: Pick<RequestInit, 'signal' | 'redirect'> = {},
  ): Promise<SiteResponse> {
    const timeout = AbortSignal.timeout(this.timeoutMs);
    const response = await this.fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      redirect,
    });
    // The timeout also covers the body.
    return { response, body: await response.text() };
  }
}
