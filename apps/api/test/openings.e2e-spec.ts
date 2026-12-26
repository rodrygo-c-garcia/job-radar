import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import {
  type PublishedOpening,
  RegisterOpenings,
} from '../src/openings/application/register-openings.js';
import { TypeOrmOpeningRepository } from '../src/openings/infrastructure/typeorm-opening-repository.js';

const FIRST = new Date('2026-03-10T07:00:00-04:00');
const SECOND = new Date('2026-03-10T11:00:00-04:00');
const THIRD = new Date('2026-03-10T15:00:00-04:00');

function publish(
  externalId: string,
  changes: Partial<PublishedOpening> = {},
): PublishedOpening {
  return {
    externalId,
    title: 'DESARROLLADOR DE SOFTWARE',
    company: 'Empresa Inventada',
    location: 'COCHABAMBA',
    country: 'BO',
    remote: false,
    description: 'Texto inventado.\nCon dos líneas.',
    postedAt: new Date('2026-03-01T12:34:56.789Z'),
    closesAt: new Date('2026-04-01T23:59:59-04:00'),
    url: `https://example.com/${externalId}`,
    ...changes,
  };
}

describe('RegisterOpenings with PostgreSQL', () => {
  let app: INestApplication;
  let database: DataSource;
  let registerOpenings: RegisterOpenings;
  let repository: TypeOrmOpeningRepository;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    database = app.get(DataSource);
    registerOpenings = app.get(RegisterOpenings, { strict: false });
    repository = app.get(TypeOrmOpeningRepository, { strict: false });
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(async () => {
    await database.query('DELETE FROM job_opening');
  });

  function register(sourceId: string, openings: PublishedOpening[], now: Date) {
    return registerOpenings.execute({ sourceId, openings, now });
  }

  async function storedOpenings(sourceId: string) {
    const openings = await repository.findBySource(sourceId);
    return openings.sort((a, b) => a.externalId.localeCompare(b.externalId));
  }

  it('keeps every field of a new opening', async () => {
    const other = publish('2', {
      title: 'CAJERO',
      location: 'LA PAZ',
      closesAt: null,
    });
    const { added } = await register('source:a', [publish('1'), other], FIRST);

    expect(added).toHaveLength(2);
    expect(await storedOpenings('source:a')).toEqual([
      {
        ...publish('1'),
        sourceId: 'source:a',
        topic: 'development',
        acceptedPlace: true,
        firstSeenAt: FIRST,
        closedAt: null,
      },
      {
        ...other,
        sourceId: 'source:a',
        topic: 'other',
        acceptedPlace: false,
        firstSeenAt: FIRST,
        closedAt: null,
      },
    ]);
  });

  it('refreshes an opening registered twice, without a second row', async () => {
    await register('source:a', [publish('1')], FIRST);
    const edited = publish('1', { title: 'TESTER QA', location: 'LA PAZ' });

    expect(await register('source:a', [edited], SECOND)).toEqual({
      added: [],
      updated: 1,
      closed: 0,
      reopened: 0,
    });
    expect(await storedOpenings('source:a')).toEqual([
      {
        ...edited,
        sourceId: 'source:a',
        topic: 'qa',
        acceptedPlace: false,
        firstSeenAt: FIRST,
        closedAt: null,
      },
    ]);
  });

  it('closes a missing opening and opens it again when it returns', async () => {
    const { added } = await register('source:a', [publish('1')], FIRST);

    const second = await register('source:a', [], SECOND);
    expect(second).toEqual({ added: [], updated: 0, closed: 1, reopened: 0 });
    expect(await storedOpenings('source:a')).toEqual([
      { ...added[0], closedAt: SECOND },
    ]);

    const third = await register('source:a', [publish('1')], THIRD);
    expect(third).toEqual({ added: [], updated: 0, closed: 0, reopened: 1 });
    expect(await storedOpenings('source:a')).toEqual(added);
  });

  it('stores once an opening that the read repeats', async () => {
    const repeated = [publish('1'), publish('1')];
    expect((await register('source:a', repeated, FIRST)).added).toHaveLength(1);
    expect((await register('source:a', repeated, SECOND)).updated).toBe(1);
    expect(await storedOpenings('source:a')).toHaveLength(1);
  });

  it('keeps apart two sources that use the same external id', async () => {
    const { added } = await register('source:a', [publish('1')], FIRST);
    const other = await register('source:b', [publish('1')], SECOND);
    expect(other.added).toHaveLength(1);

    await register('source:b', [], THIRD);
    expect(await storedOpenings('source:a')).toEqual(added);
  });

  it('rejects a second row with the same source and external id', async () => {
    const { added } = await register('source:a', [publish('1')], FIRST);

    // What a second read at the same time would try.
    const repeated = { added, updated: [], closed: [], reopened: [] };
    await expect(repository.save(repeated)).rejects.toThrow(
      /uq_job_opening_source_id_external_id/,
    );
    expect(await storedOpenings('source:a')).toEqual(added);
  });

  it('saves nothing when the read fails in the middle', async () => {
    await register('source:a', [publish('1'), publish('2')], FIRST);
    const before = await storedOpenings('source:a');

    // 1 changes and 2 closes before PostgreSQL rejects the zero byte of 4.
    const read = [
      publish('1', { title: 'TESTER QA' }),
      publish('3'),
      publish('4', { description: 'a\u0000b' }),
    ];
    await expect(register('source:a', read, SECOND)).rejects.toThrow(
      /invalid byte sequence/,
    );
    expect(await storedOpenings('source:a')).toEqual(before);
  });

  it('saves a read with more values than one statement accepts', async () => {
    const read = Array.from({ length: 5_000 }, (_, id) => publish(`${id}`));
    expect((await register('source:a', read, FIRST)).added).toHaveLength(5_000);
    expect((await register('source:a', read, SECOND)).updated).toBe(5_000);
  });
});
