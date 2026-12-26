import type { INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JOB_SOURCES } from '../src/collection/collection.module.js';
import type { JobSource } from '../src/collection/application/job-source.js';
import { COLLECTION_JOB } from '../src/collection/presentation/scheduled-collection.js';
import { ControlledSource } from './support/controlled-source.js';
import { startTestApp } from './support/start-test-app.js';

describe('with COLLECTION_ENABLED=false, as in every other suite', () => {
  let app: INestApplication | undefined;

  beforeEach(() => {
    app = undefined;
  });

  afterEach(async () => {
    await app?.close();
  });

  it('collects nothing on start nor at a later check', async () => {
    const source = new ControlledSource('source:a');
    source.finish();
    app = await startTestApp({ sources: [source] });
    await app.get(DataSource).query('DELETE FROM source_run');

    await app.get(SchedulerRegistry).getCronJob(COLLECTION_JOB).fireOnTick();
    // Time enough for a collection in the background.
    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(source.reads).toBe(0);
    expect(await app.get(DataSource).query('SELECT * FROM source_run')).toEqual(
      [],
    );
  });

  it('has the seven companies of evaluar.com and Trabajito as sources', async () => {
    app = await startTestApp();
    const sources = app.get<JobSource[]>(JOB_SOURCES, { strict: false });
    expect(sources.map(({ id }) => id)).toEqual([
      'evaluar:bancoganadero',
      'evaluar:bancoeconomico',
      'evaluar:nexocorp',
      'evaluar:bancounion',
      'evaluar:bnb',
      'evaluar:embol',
      'evaluar:grupokantutani',
      'trabajito',
    ]);
  });

  it('cannot reach any site even if a source is read by mistake', async () => {
    app = await startTestApp();
    const sources = app.get<JobSource[]>(JOB_SOURCES, { strict: false });
    expect(sources).toHaveLength(8);
    for (const source of sources) {
      await expect(source.fetchOpenings()).rejects.toThrow(
        'The tests never use the network',
      );
    }
  });
});
