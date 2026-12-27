import { readFileSync } from 'node:fs';
import type { Opening } from '../../src/openings/application/use-cases/register-openings.use-case.js';
import type { CollectedOpening } from '../../src/collection/application/ports/job-source.port.js';

const FOLDER = '../../src/collection/infrastructure/';

/** Such as "datec/careers.fixture.json". */
export const readSourceFixture = (path: string): string =>
  readFileSync(new URL(FOLDER + path, import.meta.url), 'utf8');

/** A text, an error status, another response, or an error of the network. */
export type FakeAnswer = string | number | Error | (() => Response);

/** Answers by address, and remembers what was asked, in order. */
export class FakeSite {
  readonly answers = new Map<string, FakeAnswer>();
  readonly visits: string[] = [];
  readonly requests: Request[] = [];

  answer(url: string, answer: FakeAnswer): this {
    this.answers.set(url, answer);
    return this;
  }

  /** The visits since the last call. */
  takeVisits(): string[] {
    return this.visits.splice(0);
  }

  readonly fetch: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    this.requests.push(request);
    this.visits.push(request.url);
    await Promise.resolve();
    const answer = this.answers.get(request.url);
    if (answer === undefined) {
      throw new Error(`Unexpected request: ${request.url}`);
    }
    if (answer instanceof Error) throw answer;
    if (typeof answer === 'function') return answer();
    return typeof answer === 'number'
      ? new Response('', { status: answer })
      : new Response(answer);
  };
}

/** What `openings` would store after a read. */
export function asStored(openings: CollectedOpening[], now: Date): Opening[] {
  return openings.map((opening) => ({
    ...opening,
    topic: 'development',
    acceptedPlace: true,
    firstSeenAt: now,
    closedAt: null,
  }));
}
