import { Logger } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CollectSourceUseCase } from '../src/collection/application/use-cases/collect-source.use-case.js';
import { ALERTS_JOB } from '../src/notifications/presentation/scheduled-alerts.js';
import { startTestApp } from './support/start-test-app.js';

describe('without the settings of Telegram, as in every other suite', () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    await app?.close();
    vi.restoreAllMocks();
  });

  it('works, says that the alerts are off and notifies nothing', async () => {
    const warned = vi.spyOn(Logger.prototype, 'warn').mockReturnValue();
    const telegram = vi.fn<typeof fetch>();
    app = await startTestApp({ telegram });
    const database = app.get(DataSource);
    await database.query('DELETE FROM notification');
    await app.get(CollectSourceUseCase, { strict: false }).execute({
      id: 'source:off',
      fetchOpenings: () =>
        Promise.resolve([
          {
            sourceId: 'source:off',
            externalId: '1',
            title: 'DESARROLLADOR DE SOFTWARE',
            company: 'Empresa Inventada',
            location: 'COCHABAMBA',
            country: 'BO',
            remote: false,
            description: 'Texto inventado.',
            postedAt: new Date('2026-03-01T12:00:00Z'),
            closesAt: null,
            url: 'https://example.com/1',
          },
        ]),
    });

    const job = app.get(SchedulerRegistry).getCronJob(ALERTS_JOB);
    await job.fireOnTick();
    await job.fireOnTick();
    // Time enough for a round in the background.
    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(telegram).not.toHaveBeenCalled();
    expect(await database.query('SELECT * FROM notification')).toEqual([]);
    expect(
      warned.mock.calls.filter(([text]) => /alerts are off/.test(String(text))),
    ).toHaveLength(1);
    const { status } = await request(app.getHttpServer()).get('/health');
    expect(status).toBe(200);
  });
});
