import type { Logger } from '@nestjs/common';
import type { AnalysisReporter } from '../application/ports/analysis-reporter.port.js';
import type {
  ReadingFailureKind,
  TokenUsage,
} from '../application/ports/job-reader.port.js';
import type { Analysis } from '../domain/analysis.js';
import type { ReadingCorrections } from '../domain/reading-corrections.js';

const CORRECTION_NAMES: Record<keyof ReadingCorrections, string> = {
  notConfirmed: 'not confirmed',
  withoutEvidence: 'without evidence',
  unknownCase: 'unknown case',
  impossibleYears: 'impossible years',
  contradictoryText: 'contradictory text',
  unprovenPlace: 'place without evidence',
  mainTechnology: 'main technology',
};

/**
 * Writes the analysis to the log, one line for each request. The twins of a job
 * go together, as 9+7. `GET /analyses/:openingId` has what the AI said.
 */
export class AnalysisLogger implements AnalysisReporter {
  constructor(
    private readonly logger: Pick<Logger, 'log' | 'warn' | 'error'>,
  ) {}

  analyzed(
    openingIds: readonly number[],
    { score, level }: Analysis,
    corrections: ReadingCorrections,
    tokens: TokenUsage | null,
  ): void {
    const used = tokens
      ? `${tokens.input} in, ${tokens.output} out, ${tokens.thought} thought`
      : 'not told';
    this.logger.log(
      `Opening ${openingIds.join('+')} analyzed: ${score} (${level}). Tokens: ${used}${describe(corrections)}`,
    );
  }

  askedAgain(jobs: number): void {
    const [who, whose] =
      jobs === 1
        ? ['job is', 'its analysis does not say how and from where it']
        : ['jobs are', 'their analysis does not say how and from where they'];
    this.logger.log(
      `${jobs} open ${who} asked again, once: ${whose} can be done. Until then it stays as it was`,
    );
  }

  reused(openingId: number, readOpeningId: number): void {
    this.logger.log(
      openingId === readOpeningId
        ? `Opening ${openingId} takes an analysis it already had: a change was undone`
        : `Opening ${openingId} takes the analysis of ${readOpeningId}: it is the same job`,
    );
  }

  failed(
    openingId: number,
    kind: ReadingFailureKind,
    reason: string,
    attemptsLeft: number,
  ): void {
    let next = `Attempts left: ${attemptsLeft}`;
    if (attemptsLeft === 0) next = 'It is tried again within 4 days';
    if (kind === 'refused') next = 'It is not tried again';
    this.notAnalyzed(openingId, kind, reason, next);
  }

  serviceFailed(openingId: number, reason: string, waitMs: number): void {
    const next = `The next request is in ${waitMs / 60_000} min`;
    this.notAnalyzed(openingId, 'temporary', reason, next);
  }

  settingsFailed(reason: string): void {
    this.logger.error(
      `The analysis waits and is tried again every hour. ${oneLine(reason)}`,
    );
  }

  dayFull(maxPerDay: number): void {
    this.logger.warn(
      `The analysis waits until tomorrow: it made its ${maxPerDay} requests of today`,
    );
  }

  private notAnalyzed(
    openingId: number,
    kind: ReadingFailureKind,
    reason: string,
    next: string,
  ): void {
    this.logger.warn(
      `Opening ${openingId} not analyzed (${kind}). ${oneLine(reason)}. ${next}`,
    );
  }
}

function describe(corrections: ReadingCorrections): string {
  const names = Object.keys(CORRECTION_NAMES) as (keyof ReadingCorrections)[];
  const made = names
    .filter((name) => corrections[name] > 0)
    .map((name) => `${corrections[name]} ${CORRECTION_NAMES[name]}`);
  return made.length > 0 ? `. Corrected: ${made.join(', ')}` : '';
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}
