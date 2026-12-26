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

  reused(openingId: number, readOpeningId: number): void {
    this.logger.log(
      openingId === readOpeningId
        ? `Opening ${openingId} takes an analysis it already had: a change was undone`
        : `Opening ${openingId} takes the analysis of ${readOpeningId}: it is the same job`,
    );
  }

  failed(
    openingIds: readonly number[],
    kind: ReadingFailureKind,
    reason: string,
    attemptsLeft: number,
  ): void {
    const next =
      attemptsLeft > 0
        ? `Attempts left: ${attemptsLeft}`
        : 'It is not tried again';
    this.logger.warn(
      `Opening ${openingIds.join('+')} not analyzed (${kind}). ${oneLine(reason)}. ${next}`,
    );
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
