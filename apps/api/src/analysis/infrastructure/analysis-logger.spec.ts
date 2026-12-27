import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Analysis } from '../domain/analysis.js';
import { AnalysisLogger } from './analysis-logger.js';

const analysis = {
  score: 85,
  level: 'apply',
  model: 'some-model',
  reading: { reason: 'hunter2' },
} as Analysis;

const NONE = {
  notConfirmed: 0,
  withoutEvidence: 0,
  unknownCase: 0,
  impossibleYears: 0,
  contradictoryText: 0,
  unprovenPlace: 0,
  mainTechnology: 0,
};

describe('AnalysisLogger', () => {
  const log = vi.fn();
  const warn = vi.fn();
  const error = vi.fn();
  const logger = new AnalysisLogger({ log, warn, error });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('writes one line for each analysis, without its content', () => {
    logger.analyzed([7], analysis, NONE, {
      input: 5000,
      output: 700,
      thought: 20,
    });
    logger.analyzed(
      [9, 7],
      analysis,
      { ...NONE, notConfirmed: 2, unknownCase: 1 },
      null,
    );
    expect(log.mock.calls).toEqual([
      ['Opening 7 analyzed: 85 (apply). Tokens: 5000 in, 700 out, 20 thought'],
      [
        'Opening 9+7 analyzed: 85 (apply). Tokens: not told. Corrected: 2 not confirmed, 1 unknown case',
      ],
    ]);
  });

  it('names every correction', () => {
    logger.analyzed(
      [7],
      analysis,
      {
        notConfirmed: 1,
        withoutEvidence: 2,
        unknownCase: 3,
        impossibleYears: 4,
        contradictoryText: 5,
        unprovenPlace: 6,
        mainTechnology: 7,
      },
      null,
    );
    expect(log.mock.calls[0]?.[0]).toMatch(
      /Corrected: 1 not confirmed, 2 without evidence, 3 unknown case, 4 impossible years, 5 contradictory text, 6 place without evidence, 7 main technology$/,
    );
  });

  it('says why a reading was not asked again', () => {
    logger.reused(9, 7);
    logger.reused(7, 7);
    expect(log.mock.calls).toEqual([
      ['Opening 9 takes the analysis of 7: it is the same job'],
      ['Opening 7 takes an analysis it already had: a change was undone'],
    ]);
  });

  it('says how many jobs are asked again for their place', () => {
    logger.askedAgain(22);
    logger.askedAgain(1);
    expect(log.mock.calls).toEqual([
      [
        '22 open jobs are asked again, once: their analysis does not say how and from where they can be done. Until then it stays as it was',
      ],
      [
        '1 open job is asked again, once: its analysis does not say how and from where it can be done. Until then it stays as it was',
      ],
    ]);
  });

  it('says how many attempts are left', () => {
    logger.failed(9, 'invalid', 'Not a\nreading', 2);
    logger.failed(9, 'invalid', 'Not a reading', 0);
    logger.failed(7, 'refused', 'Blocked', 0);
    expect(warn.mock.calls).toEqual([
      ['Opening 9 not analyzed (invalid). Not a reading. Attempts left: 2'],
      [
        'Opening 9 not analyzed (invalid). Not a reading. It is tried again within 4 days',
      ],
      ['Opening 7 not analyzed (refused). Blocked. It is not tried again'],
    ]);
  });

  it('says how long everything waits for the service', () => {
    logger.serviceFailed(7, 'Gemini did not answer in time', 600_000);
    expect(warn.mock.calls).toEqual([
      [
        'Opening 7 not analyzed (temporary). Gemini did not answer in time. The next request is in 10 min',
      ],
    ]);
  });

  it('says what stops everything', () => {
    logger.settingsFailed('Wrong key');
    logger.dayFull(100);
    expect(error.mock.calls).toEqual([
      ['The analysis waits and is tried again every hour. Wrong key'],
    ]);
    expect(warn.mock.calls).toEqual([
      ['The analysis waits until tomorrow: it made its 100 requests of today'],
    ]);
  });
});
