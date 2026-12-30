import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  OPENING_REPOSITORY,
  type OpeningRepository,
} from '../src/openings/application/ports/opening-repository.port.js';
import { CountOpenOpeningsUseCase } from '../src/openings/application/use-cases/count-open-openings.use-case.js';
import { FindStoredOpeningsUseCase } from '../src/openings/application/use-cases/find-stored-openings.use-case.js';
import {
  type PublishedOpening,
  RegisterOpeningsUseCase,
} from '../src/openings/application/use-cases/register-openings.use-case.js';
import { toOpening } from '../src/openings/infrastructure/persistence/opening.mapper.js';
import { OpeningOrmEntity } from '../src/openings/infrastructure/persistence/opening.orm-entity.js';
import { startTestApp } from './support/start-test-app.js';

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

describe('RegisterOpeningsUseCase with PostgreSQL', () => {
  let app: INestApplication;
  let database: DataSource;
  let registerOpenings: RegisterOpeningsUseCase;
  let repository: OpeningRepository;

  beforeAll(async () => {
    app = await startTestApp();
    database = app.get(DataSource);
    registerOpenings = app.get(RegisterOpeningsUseCase, { strict: false });
    repository = app.get<OpeningRepository>(OPENING_REPOSITORY, {
      strict: false,
    });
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
    const rows = await database
      .getRepository(OpeningOrmEntity)
      .findBy({ sourceId });
    return rows
      .map(toOpening)
      .sort((a, b) => a.externalId.localeCompare(b.externalId));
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

  it('keeps who is accepted, and forgets it when it is not said', async () => {
    const wide = publish('1', { acceptedFrom: ['CL', 'latam'] });
    const { added } = await register('source:a', [wide], FIRST);
    expect(added).toMatchObject([{ acceptedFrom: ['CL', 'latam'] }]);
    expect(await storedOpenings('source:a')).toEqual(added);

    await register('source:a', [publish('1')], SECOND);
    const [stored] = await storedOpenings('source:a');
    expect(stored?.acceptedFrom).toBeUndefined();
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

  it('takes a date that arrives later, and does not lose it', async () => {
    const undated = publish('1', { postedAt: null });
    const { added } = await register('source:a', [undated], FIRST);
    expect(added).toMatchObject([{ postedAt: null, firstSeenAt: FIRST }]);
    expect(await storedOpenings('source:a')).toEqual(added);

    const dated = [{ ...added[0], postedAt: publish('1').postedAt }];
    await register('source:a', [publish('1')], SECOND);
    expect(await storedOpenings('source:a')).toEqual(dated);
    await register('source:a', [undated], THIRD);
    expect(await storedOpenings('source:a')).toEqual(dated);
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

  it('changes nothing when it gets its stored openings again', async () => {
    const findStoredOpenings = app.get(FindStoredOpeningsUseCase, {
      strict: false,
    });
    const rows = (): Promise<unknown> =>
      database.query('SELECT * FROM job_opening ORDER BY id');
    const expired = publish('2', {
      closesAt: new Date('2026-03-09T12:00Z'),
      postedAt: null,
    });
    const changedAt = new Date('2026-03-05T18:29:11-04:00');
    await register(
      'source:a',
      [publish('1', { sourceUpdatedAt: changedAt }), expired],
      FIRST,
    );
    const before = await rows();
    expect(before).toMatchObject([
      { source_updated_at: changedAt, closed_at: null, has_posted_at: true },
      { source_updated_at: null, closed_at: FIRST, has_posted_at: false },
    ]);

    const stored = await findStoredOpenings.execute('source:a');
    expect(await register('source:a', stored, SECOND)).toEqual({
      added: [],
      updated: 2,
      closed: 0,
      reopened: 0,
    });
    expect(await rows()).toEqual(before);
  });

  it('counts the open openings of a source', async () => {
    const countOpenOpenings = app.get(CountOpenOpeningsUseCase, {
      strict: false,
    });
    await register('source:a', [publish('1'), publish('2')], FIRST);
    await register('source:b', [publish('1')], FIRST);
    expect(await countOpenOpenings.execute('source:a')).toBe(2);

    await register('source:a', [publish('1')], SECOND);
    expect(await countOpenOpenings.execute('source:a')).toBe(1);
    expect(await countOpenOpenings.execute('source:c')).toBe(0);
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

    const repeated = { added, updated: [], closed: [], reopened: [] };
    await expect(repository.update('source:a', () => repeated)).rejects.toThrow(
      /uq_job_opening_source_id_external_id/,
    );
    expect(await storedOpenings('source:a')).toEqual(added);
  });

  describe('two registrations at once', () => {
    /**
     * Starts both while nobody can write to the table, and lets them go on
     * when both are waiting. Returns what each one was waiting for.
     */
    async function registerTogether(sources: [string, string]) {
      const blocker = database.createQueryRunner();
      await blocker.startTransaction();
      let waitingFor: string[];
      let results: ReturnType<typeof register>[] = [];
      try {
        // Reading is still allowed, so an unprotected read would get old data.
        await blocker.query('LOCK TABLE job_opening IN SHARE MODE');
        results = sources.map((source) =>
          register(source, [publish('1')], FIRST),
        );
        waitingFor = await vi.waitFor(
          async () => {
            const locks = await waitingLocks();
            expect(locks).toHaveLength(sources.length);
            return locks;
          },
          { timeout: 3_000 },
        );
      } finally {
        await blocker.commitTransaction();
        await blocker.release();
        await Promise.allSettled(results);
      }
      return { waitingFor, results: await Promise.all(results) };
    }

    async function waitingLocks() {
      const rows: { type: string }[] = await database.query(
        `SELECT locktype AS type FROM pg_locks
         WHERE NOT granted AND database = (
           SELECT oid FROM pg_database WHERE datname = current_database()
         ) ORDER BY locktype`,
      );
      return rows.map(({ type }) => type);
    }

    it('of one source work one after the other, on current data', async () => {
      const { waitingFor, results } = await registerTogether([
        'source:a',
        'source:a',
      ]);

      // One was about to write. The other had not read the openings yet.
      expect(waitingFor).toEqual(['advisory', 'relation']);
      expect(
        results
          .map(({ added, updated }) => [added.length, updated])
          .sort(([a = 0], [b = 0]) => b - a),
      ).toEqual([
        [1, 0],
        [0, 1],
      ]);
      expect(await storedOpenings('source:a')).toHaveLength(1);
    });

    it('of different sources do not wait for each other', async () => {
      const { waitingFor, results } = await registerTogether([
        'source:a',
        'source:b',
      ]);

      expect(waitingFor).toEqual(['relation', 'relation']);
      expect(results.map(({ added }) => added.length)).toEqual([1, 1]);
    });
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
