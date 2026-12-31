import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  JOB_SOURCES,
  type JobSource,
} from '../src/collection/application/ports/job-source.port.js';
import { COLLECTION_JOB } from '../src/collection/presentation/scheduled-collection.js';
import type { SourceResponse } from '../src/collection/presentation/source-response.js';
import { ControlledSource } from './support/controlled-source.js';
import { startTestApp } from './support/start-test-app.js';

describe('with COLLECTION_ENABLED=false, as in every other suite', () => {
  let app: INestApplication<Server> | undefined;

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

  it('refuses a read by hand, and no source has a next one', async () => {
    const source = new ControlledSource('source:a');
    app = await startTestApp({ sources: [source] });
    const read = await request(app.getHttpServer())
      .post('/sources/source:a/runs')
      .set('X-Job-Radar', 'panel');
    expect(read.status).toBe(409);
    expect(read.body).toEqual({
      statusCode: 409,
      error: 'Conflict',
      message: 'The collection is turned off',
    });
    expect(source.reads).toBe(0);

    const { body } = await request(app.getHttpServer()).get('/sources');
    expect(body).toMatchObject([{ enabled: true, nextRunAt: null }]);
  });

  it('shows them in that order, with the name of the alerts', async () => {
    app = await startTestApp();
    const { body } = await request(app.getHttpServer()).get('/sources');
    expect((body as SourceResponse[]).map(({ name }) => name)).toEqual([
      'bancoganadero.evaluar.com',
      'bancoeconomico.evaluar.com',
      'nexocorp.evaluar.com',
      'bancounion.evaluar.com',
      'bnb.evaluar.com',
      'embol.evaluar.com',
      'grupokantutani.evaluar.com',
      'bcpbolivia.evaluar.com',
      'ypfbrefinacion.evaluar.com',
      'bagobolivia.evaluar.com',
      'proesa.evaluar.com',
      'postulate.evaluar.com',
      'bancosol.evaluar.com',
      'bancobisa.evaluar.com',
      'bancofie.evaluar.com',
      'tiendas3b.evaluar.com',
      'sofia.evaluar.com',
      'unifranz.evaluar.com',
      'assuresoft.com',
      'jalasoft.workable.com',
      'tugerente.freshteam.com',
      'datec.com.bo',
      'contably.co',
      'DuckWorks',
      'Encora',
      'joinready.recruitee.com',
      'easyapplyrekluti.recruitee.com',
      'salamancasolutions.com',
      'indatta.com',
      'getonbrd.com',
      'himalayas.app',
      'trabajito.com.bo',
    ]);
    // The others have their jobs in the address of their name.
    const addresses = (body as SourceResponse[]).flatMap(
      ({ url }) => url ?? [],
    );
    expect(addresses).toEqual([
      'https://www.assuresoft.com/careers/open-positions',
      'https://tugerente.freshteam.com/jobs',
      'https://www.datec.com.bo/carreras-inicio/',
      'https://contably.co/careers.html',
      'https://job-boards.greenhouse.io/duckworksmillworksolutions',
      'https://job-boards.greenhouse.io/encora10',
      'https://salamancasolutions.com/join-our-team/',
      'https://www.indatta.com/encuentra-tu-oportunidad-laboral-en-indatta/',
    ]);
    expect((body as SourceResponse[])[0]).not.toHaveProperty('url');
  });

  it('has every company and Trabajito as sources', async () => {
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
      'evaluar:bcpbolivia',
      'evaluar:ypfbrefinacion',
      'evaluar:bagobolivia',
      'evaluar:proesa',
      'evaluar:postulate',
      'evaluar:bancosol',
      'evaluar:bancobisa',
      'evaluar:bancofie',
      'evaluar:tiendas3b',
      'evaluar:sofia',
      'evaluar:unifranz',
      'assuresoft',
      'workable:jalasoft',
      'freshteam:tugerente',
      'datec',
      'contably',
      'greenhouse:duckworksmillworksolutions',
      'greenhouse:encora10',
      'recruitee:joinready',
      'recruitee:easyapplyrekluti',
      'salamanca',
      'indatta',
      'getonbrd',
      'himalayas',
      'trabajito',
    ]);
  });

  it('cannot reach any site even if a source is read by mistake', async () => {
    app = await startTestApp();
    const sources = app.get<JobSource[]>(JOB_SOURCES, { strict: false });
    expect(sources).toHaveLength(32);
    for (const source of sources) {
      await expect(source.fetchOpenings()).rejects.toThrow(
        'The tests never use the network',
      );
    }
  });
});
