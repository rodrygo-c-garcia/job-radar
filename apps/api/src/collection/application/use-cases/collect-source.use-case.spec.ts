import { beforeEach, describe, expect, it } from 'vitest';
import { InMemoryOpenings } from '../../../../test/support/in-memory-openings.js';
import { InMemorySourceRuns } from '../../../../test/support/in-memory-source-runs.js';
import { InMemorySourceSettings } from '../../../../test/support/in-memory-source-settings.js';
import { CountOpenOpeningsUseCase } from '../../../openings/application/use-cases/count-open-openings.use-case.js';
import { RegisterOpeningsUseCase } from '../../../openings/application/use-cases/register-openings.use-case.js';
import {
  type CollectedOpening,
  ReadStoppedError,
  SourceReadError,
} from '../ports/job-source.port.js';
import { CollectSourceUseCase } from './collect-source.use-case.js';

const START = new Date('2026-03-10T11:00:00Z');
const READ_MS = 5_000;

function collected(
  externalId: string,
  sourceId = 'source:a',
): CollectedOpening {
  return {
    sourceId,
    externalId,
    title: 'DESARROLLADOR DE SOFTWARE',
    company: 'Empresa Inventada',
    location: 'COCHABAMBA',
    country: 'BO',
    remote: false,
    description: 'Texto inventado.',
    postedAt: new Date('2026-03-01T12:00:00Z'),
    closesAt: new Date('2026-04-01T12:00:00Z'),
    url: `https://example.com/${externalId}`,
  };
}

describe('CollectSourceUseCase', () => {
  let now: Date;
  let runs: InMemorySourceRuns;
  let settings: InMemorySourceSettings;
  let openings: InMemoryOpenings;
  let collectSource: CollectSourceUseCase;

  beforeEach(() => {
    now = START;
    runs = new InMemorySourceRuns();
    settings = new InMemorySourceSettings();
    openings = new InMemoryOpenings();
    collectSource = new CollectSourceUseCase(
      new RegisterOpeningsUseCase(openings),
      new CountOpenOpeningsUseCase(openings),
      runs,
      settings,
      () => now,
    );
  });

  /** Collects a source that takes some seconds to answer. */
  function collect(
    answer: () => CollectedOpening[] | Promise<CollectedOpening[]>,
    id = 'source:a',
    isManual?: boolean,
  ) {
    const source = {
      id,
      fetchOpenings: async () => {
        now = new Date(now.getTime() + READ_MS);
        return answer();
      },
    };
    return isManual === undefined
      ? collectSource.execute(source)
      : collectSource.execute(source, { isManual });
  }

  const answers = (...ids: string[]) =>
    collect(() => ids.map((id) => collected(id)));
  const answersZero = () => answers();
  const breaks = () =>
    collect(() => {
      throw new SourceReadError('source:a', 'page 1 answered HTTP 503');
    });
  const openIds = () =>
    openings
      .all()
      .filter(({ closedAt }) => closedAt === null)
      .map(({ externalId }) => externalId);

  it('stores when the source says that it changed an opening', async () => {
    const sourceUpdatedAt = new Date('2026-03-02T12:00:00Z');
    await collect(() => [{ ...collected('1'), sourceUpdatedAt }]);
    expect(openings.all()).toMatchObject([{ sourceUpdatedAt }]);
  });

  it('stores who is accepted, when the source says it', async () => {
    const acceptedFrom = ['BO', 'CL'];
    await collect(() => [{ ...collected('1'), acceptedFrom }]);
    expect(openings.all()).toMatchObject([{ acceptedFrom }]);
  });

  it('gives the topic of its category to a title without software', async () => {
    const cloud = { title: 'Cloud Engineer', description: '' };
    await collect(() => [
      { ...collected('1'), ...cloud },
      { ...collected('2'), ...cloud, category: 'development' },
      { ...collected('3'), ...cloud, category: 'data' },
    ]);
    expect(openings.all().map(({ topic }) => topic)).toEqual([
      'other',
      'development',
      'data',
    ]);
  });

  it('does not take a remote mode of a machine for the one of the job', async () => {
    const inLaPaz = { ...collected('1'), location: 'La Paz' };
    await collect(() => [
      {
        ...inLaPaz,
        description:
          'Experience configuring remote mode in industrial controllers.',
      },
      { ...inLaPaz, externalId: '2', description: 'Mode: Remote' },
    ]);
    expect(openings.all()).toMatchObject([
      { externalId: '1', acceptedPlace: false },
      { externalId: '2', acceptedPlace: true },
    ]);
  });

  it('leaves out a job in English when its source needs Spanish', async () => {
    const description = 'You will work with the team and own the platform.';
    const foreign = { country: 'CL', remote: true, location: '', description };
    await collect(() => [
      { ...collected('1'), ...foreign },
      { ...collected('2'), ...foreign, language: 'unknown' },
    ]);
    expect(openings.all()).toMatchObject([
      { externalId: '1', acceptedPlace: true },
      { externalId: '2', acceptedPlace: false },
    ]);
  });

  it('saves no run and changes nothing when the read was stopped', async () => {
    await answers('1');
    const stopped = new ReadStoppedError('source:a');
    await expect(
      collect(() => {
        throw stopped;
      }),
    ).rejects.toBe(stopped);
    expect(runs.saved).toHaveLength(1);
    expect(openIds()).toEqual(['1']);
  });

  it('registers the openings and saves an ok run', async () => {
    const { run, added } = await answers('1', '2');

    expect(run).toEqual({
      sourceId: 'source:a',
      startedAt: START,
      finishedAt: new Date(START.getTime() + READ_MS),
      status: 'ok',
      found: 2,
      added: 2,
      updated: 0,
      closed: 0,
      reopened: 0,
      error: null,
      isManual: false,
    });
    expect(runs.saved).toEqual([run]);
    expect(added).toEqual(
      ['1', '2'].map((id) => ({
        ...collected(id),
        topic: 'development',
        acceptedPlace: true,
        firstSeenAt: START,
        closedAt: null,
      })),
    );
    expect(openings.all()).toEqual(added);
  });

  it('counts what the registration changed', async () => {
    await answers('1', '2', '3');
    await answers('1');

    const { run, added } = await answers('1', '2', '4');
    expect(run).toMatchObject({
      status: 'ok',
      found: 3,
      added: 1,
      updated: 1,
      closed: 0,
      reopened: 1,
    });
    expect(added.map(({ externalId }) => externalId)).toEqual(['4']);
    expect(runs.saved[1]).toMatchObject({ found: 1, updated: 1, closed: 2 });
  });

  it('saves a failed read with its error and changes no opening', async () => {
    await answers('1');
    const before = openings.all();

    const { run, added } = await breaks();
    expect(run).toEqual({
      sourceId: 'source:a',
      startedAt: new Date(START.getTime() + READ_MS),
      finishedAt: new Date(START.getTime() + 2 * READ_MS),
      status: 'failed',
      found: 0,
      added: 0,
      updated: 0,
      closed: 0,
      reopened: 0,
      error: 'source:a: page 1 answered HTTP 503',
      isManual: false,
    });
    expect(runs.saved.at(-1)).toEqual(run);
    expect(added).toEqual([]);
    expect(openings.all()).toEqual(before);
  });

  it.each([
    ['an error of another kind', new TypeError('bad date'), 'bad date'],
    ['an error without a message', new TypeError(), 'TypeError'],
    ['something that is not an error', 'broken', 'broken'],
  ])('saves the text of %s', async (_, error: unknown, text) => {
    const { run, cause } = await collect(() => {
      throw error;
    });
    expect(run).toMatchObject({ status: 'failed', error: text });
    expect(cause).toBe(error);
  });

  it('gives no cause when the run did not fail', async () => {
    expect((await answers('1')).cause).toBeUndefined();
    expect((await answersZero()).cause).toBeUndefined();
  });

  it('saves a failed run when the registration fails', async () => {
    openings.update = () => Promise.reject(new Error('connection lost'));

    const { run, added } = await answers('1', '2');
    expect(run).toMatchObject({
      status: 'failed',
      found: 2,
      added: 0,
      error: 'connection lost',
    });
    expect(runs.saved).toEqual([run]);
    expect(added).toEqual([]);
  });

  it('lets the error out when the run cannot be saved', async () => {
    runs.save = () => Promise.reject(new Error('connection lost'));
    await expect(answers('1')).rejects.toThrow('connection lost');
  });

  it('does not register a sudden zero', async () => {
    await answers('1');
    const before = openings.all();

    const { run, added } = await answersZero();
    expect(run).toMatchObject({
      status: 'empty',
      found: 0,
      closed: 0,
      error: null,
    });
    expect(runs.saved.at(-1)).toEqual(run);
    expect(added).toEqual([]);
    expect(openings.all()).toEqual(before);
  });

  it('believes the fourth zero in a row, without counting failures', async () => {
    await answers('1', '2');
    await answersZero();
    await answersZero();
    await breaks();
    await answersZero();
    expect(openIds()).toEqual(['1', '2']);

    const fourth = await answersZero();
    expect(fourth.run).toMatchObject({ status: 'ok', found: 0, closed: 2 });
    expect(fourth.incident).toBe('ended');
    expect(openIds()).toEqual([]);

    // Nothing is open any more, so zero is no longer suspicious.
    const fifth = await answersZero();
    expect(fifth.run).toMatchObject({ status: 'ok', closed: 0 });
    expect(fifth.incident).toBeNull();
  });

  describe('after the source was off', () => {
    async function turnOffAndOn() {
      await settings.save('source:a', { enabled: false, changedAt: now });
      now = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      await settings.save('source:a', { enabled: true, changedAt: now });
    }

    it('counts the zeros again', async () => {
      await answers('1');
      for (let time = 0; time < 3; time++) await answersZero();
      await turnOffAndOn();

      for (let time = 0; time < 3; time++) {
        expect((await answersZero()).run).toMatchObject({
          status: 'empty',
          closed: 0,
        });
      }
      expect(openIds()).toEqual(['1']);
      expect((await answersZero()).run).toMatchObject({
        status: 'ok',
        closed: 1,
      });
    });

    it('still knows the first ok run and the incident of before', async () => {
      await answers('1');
      await breaks();
      await turnOffAndOn();
      expect(await answers('1')).toMatchObject({
        firstOk: false,
        incident: 'ended',
      });
    });
  });

  describe('by hand', () => {
    const zeroByHand = () => collect(() => [], 'source:a', true);

    it('registers the openings, and the run says who asked', async () => {
      const { run, added } = await collect(
        () => [collected('1')],
        'source:a',
        true,
      );
      expect(run).toMatchObject({ status: 'ok', added: 1, isManual: true });
      expect(runs.saved).toEqual([run]);
      expect(openings.all()).toEqual(added);
    });

    it('never closes the openings by a sudden zero, however often', async () => {
      await answers('1', '2');
      for (let read = 0; read < 6; read++) {
        const { run, incident } = await zeroByHand();
        expect(run).toMatchObject({ status: 'empty', closed: 0 });
        expect(incident).toBeNull();
      }
      expect(openIds()).toEqual(['1', '2']);
    });

    it('does not count for the four zeros of the schedule', async () => {
      await answers('1');
      const statuses: string[] = [];
      for (let time = 0; time < 4; time++) {
        await zeroByHand();
        statuses.push((await answersZero()).run.status);
      }
      expect(statuses).toEqual(['empty', 'empty', 'empty', 'ok']);
      expect(openIds()).toEqual([]);
    });
  });

  it('accepts zero openings when the source never had any', async () => {
    const { run, firstOk, incident } = await answersZero();
    expect(run).toMatchObject({ status: 'ok', found: 0 });
    expect({ firstOk, incident }).toEqual({ firstOk: true, incident: null });
  });

  it('says which run is the first ok one', async () => {
    expect((await breaks()).firstOk).toBe(false);
    expect((await answers('1')).firstOk).toBe(true);
    expect((await answers('1')).firstOk).toBe(false);
    await breaks();
    expect((await answers('1')).firstOk).toBe(false);
  });

  it('says once when an incident starts and when it ends', async () => {
    const incidents = [
      await answers('1'),
      await answersZero(),
      await breaks(),
      await answers('1'),
      await answers('1'),
      await breaks(),
    ].map(({ incident }) => incident);
    expect(incidents).toEqual([
      null,
      'started',
      null,
      'ended',
      null,
      'started',
    ]);
  });

  it('keeps apart the history and the openings of each source', async () => {
    await answers('1');
    const other = await collect(() => [collected('1', 'source:b')], 'source:b');
    expect(other).toMatchObject({ firstOk: true, run: { added: 1 } });

    await breaks();
    const again = await collect(() => [collected('1', 'source:b')], 'source:b');
    expect(again).toMatchObject({ incident: null, run: { updated: 1 } });
    expect(openings.ofSource('source:a')).toHaveLength(1);
  });
});
