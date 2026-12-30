import type { Server } from 'node:http';
import { Logger, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  ANALYSIS_REPOSITORY,
  type AnalysisRepository,
} from '../src/analysis/application/ports/analysis-repository.port.js';
import {
  PROFILE_READER,
  type ProfileReader,
} from '../src/analysis/application/ports/profile-reader.port.js';
import { GetCandidateProfileUseCase } from '../src/analysis/application/use-cases/get-candidate-profile.use-case.js';
import { SaveAnalysisUseCase } from '../src/analysis/application/use-cases/save-analysis.use-case.js';
import type { ProfileSources } from '../src/analysis/domain/candidate-profile.js';
import type {
  JobReading,
  JobRequirement,
} from '../src/analysis/domain/job-reading.js';
import { SCORE_RULES } from '../src/analysis/domain/score-rules.js';
import { GetOpeningUseCase } from '../src/openings/application/use-cases/get-opening.use-case.js';
import {
  type PublishedOpening,
  RegisterOpeningsUseCase,
} from '../src/openings/application/use-cases/register-openings.use-case.js';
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
    description: 'Texto inventado.',
    postedAt: new Date('2026-03-01T12:00:00Z'),
    closesAt: null,
    url: `https://example.com/${externalId}`,
    ...changes,
  };
}

const java: JobRequirement = {
  text: 'Java',
  kind: 'technology',
  importance: 'required',
  isMain: true,
  status: 'met',
  evidence: 'Java en Empresa Inventada',
};

const reading: JobReading = {
  requirements: [java],
  role: 'backend',
  level: 'unknown',
  yearsRequired: null,
  isPaid: null,
  workplace: {
    mode: 'unknown',
    fromBolivia: 'unknown',
    evidence: '',
  },
  reason: 'Pide lo que ya usa.',
  warnings: ['Pide viajar'],
  cvHighlights: ['Java'],
  bestCase: 'tienda-inventada',
};

const partialJava: JobRequirement = { ...java, status: 'partial' };

/** One reading for each score. */
const READINGS = {
  100: reading,
  88: { ...reading, role: 'frontend' },
  75: { ...reading, role: 'other' },
  63: { ...reading, requirements: [partialJava] },
  38: { ...reading, requirements: [partialJava], role: 'other' },
} satisfies Record<number, JobReading>;

const sources: ProfileSources = {
  profile: {
    target: 'Backend',
    yearsOfExperience: 3,
    degree: 'Titulada',
    cities: ['Cochabamba'],
    modalities: ['Remoto'],
    strong: ['Java'],
    domain: [],
    alsoUsed: [],
    familiarOnly: [],
    notConfirmed: [],
    limits: [],
    languages: { spanish: 'Nativo', english: 'B1' },
  },
  cv: { experience: [], education: [], skills: [] },
  portfolio: {
    cases: [
      {
        name: 'Tienda Inventada',
        year: '2024',
        url: 'https://tienda.example.com/',
        status: 'En uso',
        role: 'Desarrollo',
        stack: ['Java'],
        planned: [],
        summary: 'Una tienda.',
        problem: 'Vender.',
        decisions: [],
        testing: null,
        contribution: [],
        outcome: 'Vende.',
        lessons: 'Medir.',
      },
    ],
  },
};

/** The same candidate one year later, without his case. */
const newerSources: ProfileSources = {
  ...sources,
  profile: { ...sources.profile, yearsOfExperience: 4 },
  portfolio: { cases: [] },
};

interface Item {
  score: number;
  level: string;
  opening: { id: number; title: string };
  sameJob: {
    openingId: number;
    sourceId: string;
    url: string;
    postedAt: string | null;
  }[];
}

describe('analyses API', () => {
  let app: INestApplication<Server>;
  let database: DataSource;
  /** What the files of the candidate have now. */
  let files: () => Promise<ProfileSources | null>;
  let restoreLogger: () => void;
  const logged = vi.fn();
  const failed = vi.fn();

  beforeAll(async () => {
    app = await startTestApp();
    database = app.get(DataSource);
    const reader = app.get<ProfileReader>(PROFILE_READER, { strict: false });
    vi.spyOn(reader, 'read').mockImplementation(() => files());
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(async () => {
    await database.query('DELETE FROM job_analysis');
    await database.query('DELETE FROM job_opening');
    files = () => Promise.resolve(sources);
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(logged);
    const error = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(failed);
    // Only these two: the reader of the profile stays replaced.
    restoreLogger = () => {
      log.mockRestore();
      error.mockRestore();
    };
  });

  afterEach(() => {
    restoreLogger();
    vi.clearAllMocks();
  });

  /** Stores the complete list of a source, as a collection does. */
  function register(
    openings: PublishedOpening[],
    now = FIRST,
    sourceId = 'source:a',
  ) {
    return app
      .get(RegisterOpeningsUseCase, { strict: false })
      .execute({ sourceId, openings, now });
  }

  async function idOf(externalId: string): Promise<number> {
    const rows: { id: number }[] = await database.query(
      'SELECT id FROM job_opening WHERE external_id = $1',
      [externalId],
    );
    if (!rows[0]) throw new Error(`"${externalId}" is not stored`);
    return rows[0].id;
  }

  /** Saves the reading of an opening, with what is stored of both now. */
  async function analyze(
    externalId: string,
    job: JobReading = reading,
    now = FIRST,
  ) {
    const opening = await app
      .get(GetOpeningUseCase, { strict: false })
      .execute(await idOf(externalId));
    const profile = await app
      .get(GetCandidateProfileUseCase, { strict: false })
      .execute();
    const repository = app.get<AnalysisRepository>(ANALYSIS_REPOSITORY, {
      strict: false,
    });
    return new SaveAnalysisUseCase(repository, () => now).execute({
      opening: opening!,
      profile: profile!,
      model: 'some-model',
      reading: job,
    });
  }

  function get(path: string) {
    return request(app.getHttpServer()).get(path);
  }

  async function list(query = '') {
    const { status, body } = await get(`/analyses${query}`);
    expect(status, JSON.stringify(body)).toBe(200);
    return body as {
      items: Item[];
      total: number;
      limit: number;
      offset: number;
    };
  }

  async function scoresOf(query = '') {
    return (await list(query)).items.map(({ score }) => score);
  }

  /** Stores one opening for each score, with its analysis. */
  async function store(scores: (keyof typeof READINGS)[]) {
    await register(scores.map((_, index) => publish(`${index + 1}`)));
    for (const [index, score] of scores.entries()) {
      await analyze(`${index + 1}`, READINGS[score]);
    }
  }

  describe('GET /analyses', () => {
    it('answers an empty page when nothing is analyzed', async () => {
      await register([publish('1')]);
      expect(await list()).toEqual({
        items: [],
        total: 0,
        limit: 50,
        offset: 0,
      });
    });

    it('answers each analysis with the summary of its opening', async () => {
      await register([
        publish('1', { closesAt: new Date('2026-04-02T03:59:59Z') }),
      ]);
      await analyze('1');
      expect(await list()).toEqual({
        items: [
          {
            score: 100,
            scoreBeforeBrakes: 100,
            brakes: [],
            level: 'apply',
            reason: 'Pide lo que ya usa.',
            workplace: reading.workplace,
            model: 'some-model',
            analyzedAt: '2026-03-10T11:00:00.000Z',
            isProfileOutdated: false,
            isContentOutdated: false,
            opening: {
              id: await idOf('1'),
              title: 'DESARROLLADOR DE SOFTWARE',
              company: 'Empresa Inventada',
              location: 'COCHABAMBA',
              country: 'BO',
              countries: ['BO'],
              region: null,
              acceptsBolivia: 'unknown',
              remote: false,
              url: 'https://example.com/1',
              postedAt: '2026-03-01T12:00:00.000Z',
              firstSeenAt: '2026-03-10T11:00:00.000Z',
              closesAt: '2026-04-02T03:59:59.000Z',
              topic: 'development',
              acceptedPlace: true,
              acceptedCities: ['Cochabamba'],
              status: 'open',
            },
            mark: { status: 'new', reason: null, changedAt: null },
            sameJob: [],
          },
        ],
        total: 1,
        limit: 50,
        offset: 0,
      });
    });

    it('goes from the best score to the lowest, with the low ones', async () => {
      await store([63, 100, 38, 88]);
      expect(await scoresOf()).toEqual([100, 88, 63, 38]);
    });

    it('orders equal scores by the one before the brakes, then by id', async () => {
      // The brake of the level leaves the first three at 60.
      const senior: JobReading = { ...reading, level: 'senior' };
      const jobs: JobReading[] = [
        { ...senior, role: 'frontend' },
        senior,
        senior,
        READINGS[63],
      ];
      await register(jobs.map((_, index) => publish(`${index + 1}`)));
      for (const [index, job] of jobs.entries()) {
        await analyze(`${index + 1}`, job);
      }
      const above = [{ name: 'above-his-experience', limit: 60 }];
      const item = async (
        externalId: string,
        score: number,
        scoreBeforeBrakes: number,
        brakes: unknown[],
      ) => ({
        score,
        scoreBeforeBrakes,
        brakes,
        opening: { id: await idOf(externalId) },
      });
      const expected = [
        await item('4', 63, 63, []),
        await item('3', 60, 88, above),
        await item('2', 60, 88, above),
        await item('1', 60, 79, above),
      ];
      const { items } = await list();
      expect(items).toHaveLength(4);
      expect(items).toMatchObject(expected);
      expect((await list('?limit=1&offset=1')).items).toMatchObject([
        expected[1],
      ]);
    });

    describe('pages', () => {
      it('never repeat or lose one with equal scores', async () => {
        await store([75, 75, 100, 75, 75]);
        const ids = async (query: string) =>
          (await list(query)).items.map(({ opening }) => opening.id);
        const stored = await Promise.all(['3', '5', '4', '2', '1'].map(idOf));
        expect(await list('?limit=2')).toMatchObject({
          total: 5,
          limit: 2,
          offset: 0,
        });
        expect(await ids('?limit=2')).toEqual(stored.slice(0, 2));
        expect(await ids('?limit=2&offset=2')).toEqual(stored.slice(2, 4));
        expect(await ids('?limit=2&offset=4')).toEqual(stored.slice(4));
      });

      it('are empty past the end, with the same total', async () => {
        await store([100]);
        expect(await list('?offset=1')).toMatchObject({ items: [], total: 1 });
      });
    });

    it.each([
      ['?level=apply', [100, 75]],
      ['?level=try', [63]],
      ['?level=low', [38]],
      ['?level=apply,low', [100, 75, 38]],
      ['?level=low&level=try', [63, 38]],
    ])('%s finds only those levels', async (query, expected) => {
      await store([38, 63, 75, 100]);
      const { items, total } = await list(query);
      expect(items.map(({ score }) => score)).toEqual(expected);
      expect(total).toBe(expected.length);
    });

    it('status is the one of the opening, open by default', async () => {
      await store([100, 63]);
      await register([publish('1')], SECOND);
      expect(await scoresOf()).toEqual([100]);
      expect(await scoresOf('?status=open')).toEqual([100]);
      expect(await list('?status=closed')).toMatchObject({
        items: [{ score: 63, opening: { status: 'closed' } }],
        total: 1,
      });
      expect(await scoresOf('?status=all')).toEqual([100, 63]);
      expect(await scoresOf('?status=all&level=try')).toEqual([63]);
    });

    it('keeps an opening that no longer passes the filters', async () => {
      await store([100]);
      await register(
        [publish('1', { title: 'CAJERO', location: 'LA PAZ' })],
        SECOND,
      );
      expect(await list()).toMatchObject({
        items: [
          {
            isContentOutdated: true,
            opening: { topic: 'other', acceptedPlace: false },
          },
        ],
        total: 1,
      });
    });

    it('does not limit an office when only the text names one of his cities', async () => {
      const description = 'La oficina está en Santa Cruz.';
      await register([
        publish('1', { location: 'Bolivia', description }),
        publish('2', { location: 'Bolivia', title: 'DESARROLLADOR JAVA' }),
        publish('3', { location: 'LA PAZ', title: 'QA', description }),
      ]);
      const office: JobReading = {
        ...reading,
        workplace: { mode: 'on-site', fromBolivia: 'yes', evidence: 'oficina' },
      };
      for (const id of ['1', '2', '3']) await analyze(id, office);
      const { items } = await list();
      const scores = new Map(
        items.map(({ opening, score }) => [opening.id, score]),
      );
      expect(scores).toEqual(
        new Map([
          [await idOf('1'), 100],
          [await idOf('2'), 45],
          [await idOf('3'), 45],
        ]),
      );
      expect(await scoresOf('?level=apply')).toEqual([100]);
      const { body } = await get(`/analyses/${await idOf('1')}`);
      expect(body).toMatchObject({ score: 100, brakes: [] });
      expect(
        await database.query('SELECT score FROM job_analysis ORDER BY score'),
      ).toEqual([{ score: 45 }, { score: 45 }, { score: 100 }]);
    });

    it('has only the latest one of an opening, and filters by it', async () => {
      await store([100]);
      files = () => Promise.resolve(newerSources);
      await analyze('1', READINGS[38], SECOND);
      expect(await list()).toMatchObject({ items: [{ score: 38 }], total: 1 });
      expect(await list('?level=apply')).toMatchObject({ items: [], total: 0 });
    });

    it('leaves out a reading that does not fit, and reports it', async () => {
      await store([100, 88, 75]);
      const damaged = await idOf('2');
      await database.query(
        `UPDATE job_analysis SET reading = '{"requirements": "hunter2"}'
         WHERE opening_id = $1`,
        [damaged],
      );
      // The total counts it, so the pages do not move.
      expect(await list()).toMatchObject({
        items: [{ score: 100 }, { score: 75 }],
        total: 3,
      });
      expect((await get(`/analyses/${damaged}`)).status).toBe(404);
      const text = failed.mock.calls.flat().join('\n');
      expect(text).toContain(`of the opening ${damaged} is left out`);
      expect(text).toContain('requirements: ');
      expect(text).not.toContain('hunter2');
    });

    describe('with a job in several sources', () => {
      const NEWER = { postedAt: new Date('2026-03-05T12:00:00Z') };
      const linkTo = async (externalId: 'new' | 'old', sourceId: string) => ({
        openingId: await idOf(externalId),
        sourceId,
        url: `https://example.com/${externalId}`,
        postedAt:
          externalId === 'new'
            ? '2026-03-05T12:00:00.000Z'
            : '2026-03-01T12:00:00.000Z',
      });

      /** The opening and the twins of each item, by their external ids. */
      async function jobs(query = '') {
        const { items, total } = await list(query);
        const rows: { id: number; external_id: string }[] =
          await database.query('SELECT id, external_id FROM job_opening');
        const name = (id: number) =>
          rows.find((row) => row.id === id)?.external_id;
        return {
          items: items.map(({ opening, sameJob }) => [
            name(opening.id),
            ...sameJob.map(({ openingId }) => name(openingId)),
          ]),
          total,
        };
      }

      it('is one item, with its newest posting first', async () => {
        await register([publish('new', NEWER)]);
        await register([publish('old')], FIRST, 'source:b');
        await analyze('new');
        await analyze('old');
        const { items, total } = await list();
        expect(total).toBe(1);
        expect(items).toHaveLength(1);
        expect(items[0]).toMatchObject({
          opening: { id: await idOf('new') },
          sameJob: [await linkTo('old', 'source:b')],
        });
        for (const [id, twin] of [
          ['new', await linkTo('old', 'source:b')],
          ['old', await linkTo('new', 'source:a')],
        ] as const) {
          const openingId = await idOf(id);
          const { body } = await get(`/analyses/${openingId}`);
          expect(body).toMatchObject({
            opening: { id: openingId },
            sameJob: [twin],
          });
        }
      });

      it.each([
        ['old', 'new'],
        ['new', 'old'],
      ])(
        'uses the analysis of "%s" when "%s" has none',
        async (read, unread) => {
          await register([publish('new', NEWER)]);
          // Another text, so the versions of the content are different.
          const old = publish('old', { description: 'Otro texto inventado.' });
          await register([old], FIRST, 'source:b');
          await analyze(read, READINGS[88]);
          const answer = { score: 88, isContentOutdated: false };
          expect(await list()).toMatchObject({
            items: [{ ...answer, opening: { id: await idOf('new') } }],
            total: 1,
          });
          const openingId = await idOf(unread);
          const { status, body } = await get(`/analyses/${openingId}`);
          expect(status).toBe(200);
          expect(body).toMatchObject({ ...answer, opening: { id: openingId } });
        },
      );

      it('prefers the analysis of each posting to the one of its twin', async () => {
        await register([publish('new', NEWER)]);
        await register([publish('old')], FIRST, 'source:b');
        await analyze('new', READINGS[63]);
        await analyze('old', READINGS[100]);
        expect(await scoresOf()).toEqual([63]);
        expect(await list('?level=apply')).toMatchObject({
          items: [],
          total: 0,
        });
        const { body } = await get(`/analyses/${await idOf('old')}`);
        expect(body).toMatchObject({ score: 100 });
      });

      it('does not prefer an old analysis to one of the present content', async () => {
        await register([publish('new', NEWER)]);
        await register([publish('old')], FIRST, 'source:b');
        await analyze('new', READINGS[100]);
        await analyze('old', READINGS[63]);
        const edited = { ...NEWER, description: 'Ahora pide Go.' };
        await register([publish('new', edited)], SECOND);
        const expected = { score: 63, isContentOutdated: false };
        expect(await list()).toMatchObject({
          items: [{ ...expected, opening: { id: await idOf('new') } }],
          total: 1,
        });
        const { body } = await get(`/analyses/${await idOf('new')}`);
        expect(body).toMatchObject(expected);

        // Without one of the present content, the latest one.
        await register(
          [publish('old', { description: 'Ahora pide Ruby.' })],
          SECOND,
          'source:b',
        );
        await analyze('new', READINGS[88], SECOND);
        await register(
          [publish('new', { ...NEWER, description: 'Ahora pide Rust.' })],
          THIRD,
        );
        expect(await list()).toMatchObject({
          items: [{ score: 88, isContentOutdated: true }],
        });
      });

      it('uses the twin when the reading of a posting is damaged', async () => {
        await register([publish('new', NEWER)]);
        await register([publish('old')], FIRST, 'source:b');
        await analyze('new');
        await analyze('old', READINGS[88]);
        await database.query(
          `UPDATE job_analysis SET reading = '{}' WHERE opening_id = $1`,
          [await idOf('new')],
        );
        expect(await list()).toMatchObject({
          items: [{ score: 88, opening: { id: await idOf('new') } }],
          total: 1,
        });
      });

      it('counts and pages jobs, without repeating or losing one', async () => {
        const titles = ['Desarrollador Java', 'Desarrollador Go', 'QA'];
        const of = (source: string) =>
          titles.map((title, index) => publish(`${source}${index}`, { title }));
        await register(of('a'));
        await register(of('b'), FIRST, 'source:b');
        await register(
          [publish('c0', { title: titles[0] })],
          FIRST,
          'source:c',
        );
        for (const id of ['a0', 'a1', 'a2', 'b0', 'b1', 'b2', 'c0']) {
          await analyze(id);
        }
        const all = [
          ['c0', 'b0', 'a0'],
          ['b2', 'a2'],
          ['b1', 'a1'],
        ];
        expect(await jobs()).toEqual({ items: all, total: 3 });
        for (const [index, job] of all.entries()) {
          expect(await jobs(`?limit=1&offset=${index}`)).toEqual({
            items: [job],
            total: 3,
          });
        }
        expect(await jobs('?offset=3')).toEqual({ items: [], total: 3 });
      });

      it('never hides an open posting behind a closed twin', async () => {
        await register([publish('closed', NEWER)]);
        await register([publish('open')], FIRST, 'source:b');
        await analyze('closed');
        await analyze('open');
        await register([], SECOND);
        expect(await jobs()).toEqual({ items: [['open']], total: 1 });
        expect(await jobs('?status=closed')).toEqual({
          items: [['closed']],
          total: 1,
        });
        expect(await jobs('?status=all')).toEqual({
          items: [['open'], ['closed']],
          total: 2,
        });

        await register([], SECOND, 'source:b');
        expect(await jobs()).toEqual({ items: [], total: 0 });
        expect(await jobs('?status=closed')).toEqual({
          items: [['closed', 'open']],
          total: 1,
        });
      });
    });

    it.each([
      ['?level=great', 'level'],
      ['?level=apply,great', 'level'],
      ['?level=', 'level'],
      ['?status=pending', 'status'],
      ['?status=', 'status'],
      ['?limit=0', 'limit'],
      ['?limit=101', 'limit'],
      ['?limit=ten', 'limit'],
      ['?offset=-1', 'offset'],
      ['?offset=99999999999999999999', 'offset'],
      ['?topic=qa', 'topic'],
    ])('answers 400 to %s and names %s', async (query, name) => {
      const { status, body } = await get(`/analyses${query}`);
      expect(status).toBe(400);
      expect(body).toEqual({
        statusCode: 400,
        error: 'Bad Request',
        message: [expect.stringMatching(new RegExp(`\\b${name}\\b`))],
      });
    });
  });

  describe('GET /analyses/:openingId', () => {
    it('adds what explains the score and the address of the case', async () => {
      await register([publish('1')]);
      const degree: JobRequirement = {
        text: 'Título en Sistemas',
        kind: 'education',
        importance: 'required',
        isMain: false,
        status: 'met',
        evidence: 'Titulada',
      };
      await analyze('1', {
        ...reading,
        requirements: [java, degree],
        level: 'senior',
        yearsRequired: 5,
      });
      const { items } = await list();
      const { status, body } = await get(`/analyses/${await idOf('1')}`);
      expect(status).toBe(200);
      expect(body).toEqual({
        ...items[0],
        score: 60,
        scoreBeforeBrakes: 89,
        level: 'try',
        role: 'backend',
        jobLevel: 'senior',
        yearsRequired: 5,
        isPaid: null,
        groups: [
          { name: 'technologies', points: 45, maximum: 45 },
          { name: 'experience', points: 15, maximum: 25 },
          { name: 'role', points: 15, maximum: 15 },
          { name: 'conditions', points: 5, maximum: 5 },
        ],
        brakes: [{ name: 'above-his-experience', limit: 60 }],
        requirements: [java, degree],
        warnings: ['Pide viajar'],
        cvHighlights: ['Java'],
        bestCase: 'tienda-inventada',
        bestCaseUrl: 'https://tienda.example.com/',
      });
    });

    async function detail() {
      const { status, body } = await get(`/analyses/${await idOf('1')}`);
      expect(status, JSON.stringify(body)).toBe(200);
      return body as object;
    }

    it('has no address without a best case', async () => {
      await register([publish('1')]);
      await analyze('1', { ...reading, bestCase: null });
      expect(await detail()).toMatchObject({
        bestCase: null,
        bestCaseUrl: null,
      });
    });

    it('answers the latest one, and tells when the profile changed', async () => {
      await store([100]);
      files = () => Promise.resolve(newerSources);
      // The current profile does not have the case.
      expect(await detail()).toMatchObject({
        score: 100,
        isProfileOutdated: true,
        isContentOutdated: false,
        bestCase: 'tienda-inventada',
        bestCaseUrl: null,
      });

      await analyze('1', READINGS[63], SECOND);
      expect(await detail()).toMatchObject({
        score: 63,
        isProfileOutdated: false,
      });

      // With the first profile again, the latest is still the other one.
      files = () => Promise.resolve(sources);
      expect(await detail()).toMatchObject({
        score: 63,
        isProfileOutdated: true,
      });
    });

    it('replaces the one with the same versions, which is the latest', async () => {
      await store([100]);
      files = () => Promise.resolve(newerSources);
      await analyze('1', READINGS[63], SECOND);
      files = () => Promise.resolve(sources);
      await analyze('1', READINGS[38], THIRD);
      expect(await detail()).toMatchObject({
        score: 38,
        analyzedAt: THIRD.toISOString(),
      });
      expect(
        await database.query('SELECT score FROM job_analysis ORDER BY score'),
      ).toEqual([{ score: 38 }, { score: 63 }]);
    });

    it('tells when the posting changed, until it is analyzed again', async () => {
      await store([100]);
      await register(
        [publish('1', { description: 'Texto inventado. Pide Go.' })],
        SECOND,
      );
      expect(await detail()).toMatchObject({
        score: 100,
        isProfileOutdated: false,
        isContentOutdated: true,
      });
      await analyze('1', READINGS[38], SECOND);
      expect(await detail()).toMatchObject({
        score: 38,
        isContentOutdated: false,
      });
      expect(
        await database.query('SELECT count(*)::int FROM job_analysis'),
      ).toEqual([{ count: 2 }]);
    });

    it.each<[string, typeof files]>([
      ['there is no profile', () => Promise.resolve(null)],
      ['a file is wrong', () => Promise.reject(new Error('cv: wrong shape'))],
    ])('answers without the profile when %s', async (_, read) => {
      await store([100]);
      files = read;
      const expected = { score: 100, isProfileOutdated: null };
      expect(await detail()).toMatchObject({ ...expected, bestCaseUrl: null });
      expect(await list()).toMatchObject({ items: [expected] });
    });

    it('answers a closed opening too', async () => {
      await store([100]);
      await register([], SECOND);
      expect(await detail()).toMatchObject({ opening: { status: 'closed' } });
    });

    it('answers 404 to an opening without analysis', async () => {
      await register([publish('1')]);
      const id = await idOf('1');
      const { status, body } = await get(`/analyses/${id}`);
      expect(status).toBe(404);
      expect(body).toEqual({
        statusCode: 404,
        error: 'Not Found',
        message: `No analysis has the opening id ${id}`,
      });
    });

    it.each(['0', '2147483648'])(
      'answers 404 when no opening has the id %s',
      async (id) => {
        expect((await get(`/analyses/${id}`)).status).toBe(404);
      },
    );

    it.each(['abc', '1.5', '-1', '99999999999999999999'])(
      'answers 400 when the id is "%s"',
      async (id) => {
        const { status, body } = await get(`/analyses/${id}`);
        expect(status).toBe(400);
        expect(body).toEqual({
          statusCode: 400,
          error: 'Bad Request',
          message: [expect.stringMatching(/^openingId: /)],
        });
      },
    );
  });

  describe('when the app starts', () => {
    /** Closing waits for the work in the background. */
    async function restart() {
      await (await startTestApp()).close();
    }

    const stored = (): Promise<unknown> =>
      database.query(
        `SELECT score, level, rules_version FROM job_analysis
         ORDER BY opening_id`,
      );

    const updates = () =>
      logged.mock.calls
        .map(([line]) => String(line))
        .filter((line) => line.startsWith('The rules of the score changed'));

    it('computes again the scores made with other rules', async () => {
      await register([publish('1'), publish('2'), publish('3')]);
      await analyze('1');
      await analyze('2', { ...reading, yearsRequired: 5 });
      await analyze('3');
      await database.query(
        `UPDATE job_analysis SET reading = '{}' WHERE opening_id = $1`,
        [await idOf('3')],
      );
      // The years are the ones of each analysis, not the ones of now.
      files = () => Promise.resolve(newerSources);

      const { version, brakes } = SCORE_RULES;
      SCORE_RULES.version = version + 1;
      SCORE_RULES.brakes = { ...brakes, 'above-his-experience': 40 };
      try {
        await restart();
        expect(await stored()).toEqual([
          { score: 100, level: 'apply', rules_version: version + 1 },
          { score: 40, level: 'low', rules_version: version + 1 },
          { score: 100, level: 'apply', rules_version: version },
        ]);
        expect(updates()).toEqual([
          'The rules of the score changed: 2 analyses computed again, 1 changed',
        ]);
        expect(failed.mock.calls.flat().join('\n')).toContain(
          `of the opening ${await idOf('3')} is left out`,
        );
      } finally {
        SCORE_RULES.version = version;
        SCORE_RULES.brakes = brakes;
      }
    });

    it('keeps the score of a reading without the place, and limits the others', async () => {
      const away: JobReading = {
        ...reading,
        workplace: { mode: 'hybrid', fromBolivia: 'yes', evidence: 'Híbrido' },
      };
      await register([
        publish('1', { location: 'LA PAZ', remote: true }),
        publish('2', { location: 'LA PAZ', remote: true, title: 'QA' }),
        publish('3', { location: 'WARNES' }),
      ]);
      await analyze('1');
      await analyze('2', away);
      await analyze('3', away);
      // As the version before left them.
      await database.query(
        `UPDATE job_analysis SET score = 100, level = 'apply', rules_version = 1`,
      );
      await database.query(
        `UPDATE job_analysis SET reading = reading - 'workplace'
         WHERE opening_id = $1`,
        [await idOf('1')],
      );
      await restart();
      const { version } = SCORE_RULES;
      expect(await stored()).toEqual([
        { score: 100, level: 'apply', rules_version: version },
        { score: 45, level: 'low', rules_version: version },
        { score: 100, level: 'apply', rules_version: version },
      ]);
      expect(updates()).toEqual([
        'The rules of the score changed: 3 analyses computed again, 1 changed',
      ]);
      expect(failed).not.toHaveBeenCalled();
      // The list scores again by itself, and must say the same.
      const { items } = await list();
      expect(
        Object.fromEntries(
          items.map(({ opening, ...item }) => [opening.id, item]),
        ),
      ).toMatchObject({
        [await idOf('1')]: { score: 100, brakes: [], workplace: null },
        [await idOf('2')]: {
          score: 45,
          brakes: [{ name: 'not-from-here', limit: 45 }],
          workplace: away.workplace,
        },
        [await idOf('3')]: { score: 100, brakes: [] },
      });
      const { body } = await get(`/analyses/${await idOf('2')}`);
      expect(body).toMatchObject({ score: 45, workplace: away.workplace });
    });

    it('leaves the ones made with the current rules', async () => {
      await store([100]);
      await database.query('UPDATE job_analysis SET score = 1');
      await restart();
      expect(await stored()).toMatchObject([{ score: 1 }]);
      expect(updates()).toEqual([]);
    });
  });

  it('gives the current analysis of several openings, without a damaged one', async () => {
    await store([100, 88, 75]);
    await register([publish('1'), publish('2'), publish('3'), publish('4')]);
    await analyze('1', READINGS[63], SECOND);
    await database.query(
      `UPDATE job_analysis SET reading = '{}' WHERE opening_id = $1`,
      [await idOf('2')],
    );
    const ids = await Promise.all(['1', '2', '4'].map(idOf));
    const repository = app.get<AnalysisRepository>(ANALYSIS_REPOSITORY, {
      strict: false,
    });
    expect(await repository.findCurrentOf(ids)).toMatchObject([
      { openingId: ids[0], score: 63, analyzedAt: SECOND },
    ]);
    expect(await repository.findCurrentOf([])).toEqual([]);
    // It is asked every minute.
    expect(failed).not.toHaveBeenCalled();
  });

  it('has no way to change an analysis', async () => {
    await store([100]);
    const path = `/analyses/${await idOf('1')}`;
    const server = request(app.getHttpServer());
    expect((await server.post('/analyses').send({})).status).toBe(404);
    expect((await server.patch(path).send({})).status).toBe(404);
    expect((await server.delete(path)).status).toBe(404);
  });
});
