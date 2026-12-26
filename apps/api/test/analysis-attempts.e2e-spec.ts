import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  ATTEMPT_HISTORY,
  type AttemptHistory,
  type NewAttempt,
} from '../src/analysis/application/ports/attempt-history.port.js';
import type { AttemptResult } from '../src/analysis/domain/attempt-rules.js';
import { startTestApp } from './support/start-test-app.js';

const FIRST = new Date('2026-03-10T07:00:00-04:00');
const SECOND = new Date('2026-03-10T07:01:00-04:00');

const attempt = (changes: Partial<NewAttempt> = {}): NewAttempt => ({
  openingId: 7,
  profileVersion: 'p1',
  contentVersion: 'c1',
  model: 'some-model',
  attemptedAt: FIRST,
  ...changes,
});

describe('history of the requests to the AI', () => {
  let app: INestApplication;
  let database: DataSource;
  let history: AttemptHistory;

  beforeAll(async () => {
    app = await startTestApp();
    database = app.get(DataSource);
    history = app.get(ATTEMPT_HISTORY, { strict: false });
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(async () => {
    await database.query('DELETE FROM analysis_attempt');
  });

  const rows = (): Promise<object[]> =>
    database.query(
      `SELECT opening_id, profile_version, content_version, model, result,
              input_tokens, output_tokens, thought_tokens, attempted_at
       FROM analysis_attempt ORDER BY id`,
    );

  it('has each request since it starts, and then how it ended', async () => {
    const row = {
      opening_id: 7,
      profile_version: 'p1',
      content_version: 'c1',
      model: 'some-model',
      result: 'unfinished',
      input_tokens: null,
      output_tokens: null,
      thought_tokens: null,
      attempted_at: FIRST,
    };
    const first = await history.start(attempt());
    const second = await history.start(attempt());
    expect(await rows()).toEqual([row, row]);

    await history.finish(first, 'read', {
      input: 5000,
      output: 700,
      thought: 0,
    });
    await history.finish(second, 'temporary', null);
    expect(await rows()).toEqual([
      {
        ...row,
        result: 'read',
        input_tokens: 5000,
        output_tokens: 700,
        thought_tokens: 0,
      },
      { ...row, result: 'temporary' },
    ]);
  });

  it('finds the ones of some openings with one profile and model', async () => {
    const id = await history.start(attempt());
    await history.finish(id, 'invalid', null);
    await history.start(attempt({ openingId: 8, contentVersion: 'c2' }));
    await history.start(attempt({ openingId: 9 }));
    await history.start(attempt({ profileVersion: 'p2' }));
    await history.start(attempt({ model: 'other-model' }));

    const found = await history.find([7, 8], 'p1', 'some-model');
    expect(found).toHaveLength(2);
    expect(found).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          openingId: 7,
          contentVersion: 'c1',
          result: 'invalid',
          attemptedAt: FIRST,
        }),
        expect.objectContaining({
          openingId: 8,
          contentVersion: 'c2',
          result: 'unfinished',
        }),
      ]),
    );
    expect(await history.find([], 'p1', 'some-model')).toEqual([]);
  });

  it('finds the ones after the last that got an answer', async () => {
    const add = async (openingId: number, result: AttemptResult) =>
      history.finish(await history.start(attempt({ openingId })), result, null);
    const found = async () =>
      (await history.findSinceWorked()).map(({ openingId }) => openingId);
    expect(await found()).toEqual([]);
    await add(1, 'temporary');
    await add(2, 'settings');
    await add(3, 'unfinished');
    expect(await found()).toEqual([1, 2, 3]);
    for (const result of ['read', 'invalid', 'refused'] as const) {
      await add(4, result);
      expect(await found()).toEqual([]);
      await add(5, 'temporary');
      expect(await found()).toEqual([5]);
    }
  });

  it('counts the ones since a time, whatever their opening', async () => {
    await history.start(attempt());
    await history.start(attempt({ openingId: 8, attemptedAt: SECOND }));
    expect(await history.countSince(FIRST)).toBe(2);
    expect(await history.countSince(SECOND)).toBe(1);
    expect(await history.countSince(new Date(SECOND.getTime() + 1))).toBe(0);
  });
});
