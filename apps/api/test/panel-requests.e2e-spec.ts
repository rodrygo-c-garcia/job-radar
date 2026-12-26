import type { Server } from 'node:http';
import {
  Controller,
  Delete,
  Get,
  type INestApplication,
  Options,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import request from 'supertest';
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
import { startTestApp } from './support/start-test-app.js';

const work = vi.fn();

/** Stands for an endpoint of tomorrow, which says nothing about the header. */
@Controller('future')
class FutureController {
  @Get()
  get(): object {
    work();
    return {};
  }

  @Options()
  options(): object {
    work();
    return {};
  }

  @Post()
  post(): object {
    work();
    return {};
  }

  @Put()
  put(): object {
    work();
    return {};
  }

  @Patch()
  patch(): object {
    work();
    return {};
  }

  @Delete()
  delete(): object {
    work();
    return {};
  }
}

const OTHER_PAGE = 'https://other-page.example.com';

describe('requests that change something', () => {
  let app: INestApplication<Server>;
  let database: DataSource;

  beforeAll(async () => {
    app = await startTestApp({
      controllers: [FutureController],
    });
    database = app.get(DataSource);
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => {
    work.mockClear();
  });

  const server = () => request(app.getHttpServer());
  const FORBIDDEN = {
    statusCode: 403,
    error: 'Forbidden',
    message:
      'A request that changes something needs the header X-Job-Radar: panel',
  };

  it.each(['post', 'put', 'patch', 'delete'] as const)(
    'needs the header in a %s, without the endpoint asking for it',
    async (method) => {
      const { status, body } = await server()[method]('/future');
      expect(status).toBe(403);
      expect(body).toEqual(FORBIDDEN);
      expect(work).not.toHaveBeenCalled();

      const allowed = await server()
        [method]('/future')
        .set('x-job-radar', 'panel');
      expect(allowed.status).toBeLessThan(300);
      expect(work).toHaveBeenCalledTimes(1);
    },
  );

  it.each(['', 'Panel', 'panel, panel', 'true'])(
    'answers 403 to the value "%s"',
    async (value) => {
      const { status } = await server()
        .post('/future')
        .set('X-Job-Radar', value);
      expect(status).toBe(403);
      expect(work).not.toHaveBeenCalled();
    },
  );

  it('does not need it to read', async () => {
    expect((await server().get('/future')).status).toBe(200);
    expect((await server().head('/future')).status).toBe(200);
    expect((await server().options('/future')).status).toBe(200);
    expect((await server().get('/openings')).status).toBe(200);
    expect((await server().get('/health')).status).toBe(200);
  });

  it('answers 403 to a mark before it reads or checks anything', async () => {
    const runner = Object.getPrototypeOf(database.createQueryRunner()) as {
      query: (...input: unknown[]) => unknown;
    };
    const query = vi.spyOn(runner, 'query');
    try {
      const { status, body } = await server()
        .put('/openings/abc/mark')
        .send({ status: 'wrong' });
      expect(status).toBe(403);
      expect(body).toEqual(FORBIDDEN);
      expect(query).not.toHaveBeenCalled();
    } finally {
      query.mockRestore();
    }
  });

  it('never lets another page read or send, also in a preflight', async () => {
    const preflight = await server()
      .options('/openings/1/mark')
      .set('Origin', OTHER_PAGE)
      .set('Access-Control-Request-Method', 'PUT')
      .set('Access-Control-Request-Headers', 'x-job-radar,content-type');
    const answers = [
      preflight,
      await server().get('/openings').set('Origin', OTHER_PAGE),
      await server().put('/openings/1/mark').set('Origin', OTHER_PAGE),
      await server()
        .post('/future')
        .set('Origin', OTHER_PAGE)
        .set('X-Job-Radar', 'panel'),
    ];
    for (const { headers } of answers) {
      expect(
        Object.keys(headers as object).filter((name) =>
          name.startsWith('access-control-'),
        ),
      ).toEqual([]);
    }
  });
});
