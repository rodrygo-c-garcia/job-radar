import type { Server } from 'node:http';
import { type AddressInfo, connect } from 'node:net';
import {
  Controller,
  type INestApplication,
  Module,
  Post,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { HostCheck } from '../src/shared/security/host-check.js';
import { startTestApp } from './support/start-test-app.js';

const OTHER_HOST = 'other-page.example.com:3000';
const FORBIDDEN = {
  statusCode: 403,
  error: 'Forbidden',
  message:
    'The API only answers to the hosts localhost, 127.0.0.1, [::1] and api',
};

@Controller('small')
class SmallController {
  @Post()
  post(): object {
    return {};
  }
}

@Module({ controllers: [SmallController], providers: [HostCheck] })
class SmallModule {}

// The tests create the server after the modules, and main.ts before them.
it('checks the host in an app created as in main.ts', async () => {
  const app = await NestFactory.create<INestApplication<Server>>(SmallModule, {
    logger: false,
  });
  try {
    await app.init();
    const post = (host: string, text: string) =>
      request(app.getHttpServer())
        .post('/small')
        .set('Host', host)
        .set('Content-Type', 'application/json')
        .send(text);
    expect((await post('localhost:3000', '{}')).status).toBe(201);
    expect((await post('localhost:3000', '{')).status).toBe(400);
    const { status, body } = await post(OTHER_HOST, '{');
    expect(status).toBe(403);
    expect(body).toEqual(FORBIDDEN);
  } finally {
    await app.close();
  }
});

describe('host of the requests', () => {
  let app: INestApplication<Server>;

  beforeAll(async () => {
    app = await startTestApp();
    await app.listen(0, '127.0.0.1');
  });

  afterAll(async () => {
    await app?.close();
  });

  const server = () => request(app.getHttpServer());

  /** The answer to a request written by hand, as no client sends it. */
  function send(...lines: string[]): Promise<string> {
    const { port } = app.getHttpServer().address() as AddressInfo;
    return new Promise((resolve, reject) => {
      let answer = '';
      connect(port, '127.0.0.1')
        .on('data', (data) => (answer += data.toString()))
        .on('end', () => resolve(answer))
        .on('error', reject)
        .write([...lines, 'Connection: close', '', ''].join('\r\n'));
    });
  }

  it.each(['localhost:3000', '127.0.0.1:3000', '[::1]:3000', 'api:3000'])(
    'answers to %s',
    async (host) => {
      const { status } = await server().get('/openings').set('Host', host);
      expect(status).toBe(200);
    },
  );

  it.each(['/openings', '/analyses', '/sources', '/profile', '/health'])(
    'answers 403 to another host in GET %s, without reading anything',
    async (path) => {
      const runner = Object.getPrototypeOf(
        app.get(DataSource).createQueryRunner(),
      ) as { query: (...input: unknown[]) => unknown };
      const query = vi.spyOn(runner, 'query');
      try {
        const { status, body } = await server()
          .get(path)
          .set('Host', OTHER_HOST);
        expect(status).toBe(403);
        expect(body).toEqual(FORBIDDEN);
        expect(query).not.toHaveBeenCalled();
      } finally {
        query.mockRestore();
      }
    },
  );

  it('does not let the header of the panel or of a proxy replace it', async () => {
    const { status, body } = await server()
      .put('/sources/any')
      .set('Host', OTHER_HOST)
      .set('X-Forwarded-Host', 'localhost')
      .set('X-Job-Radar', 'panel')
      .send({ enabled: false });
    expect(status).toBe(403);
    expect(body).toEqual(FORBIDDEN);
  });

  it('covers the routes that do not exist', async () => {
    expect((await server().get('/nothing')).status).toBe(404);
    const { status, body } = await server()
      .get('/nothing')
      .set('Host', OTHER_HOST);
    expect(status).toBe(403);
    expect(body).toEqual(FORBIDDEN);
  });

  it.each([
    ['broken', '{"enabled":', 400],
    ['huge', JSON.stringify('x'.repeat(200_000)), 413],
  ])('goes before a %s body', async (_, text, ownStatus) => {
    const put = () =>
      server()
        .put('/sources/any')
        .set('X-Job-Radar', 'panel')
        .set('Content-Type', 'application/json');
    expect((await put().send(text)).status).toBe(ownStatus);
    const { status, body } = await put().set('Host', OTHER_HOST).send(text);
    expect(status).toBe(403);
    expect(body).toEqual(FORBIDDEN);
  });

  it.each([
    ['HTTP/1.0', []],
    ['HTTP/1.1', ['Host:']],
  ])('answers 403 without a host (%s, %j)', async (version, headers) => {
    const answer = await send(`GET /openings ${version}`, ...headers);
    expect(answer).toMatch(/^HTTP\/1\.1 403 Forbidden\r\n/);
    expect(answer).toContain(JSON.stringify(FORBIDDEN.message));
  });

  it('leaves to Node an HTTP/1.1 without a host, which is an error', async () => {
    expect(await send('GET /openings HTTP/1.1')).toMatch(
      /^HTTP\/1\.1 400 Bad Request\r\n/,
    );
  });

  it.each([
    ['localhost:3000', (status: number) => status !== 403],
    [OTHER_HOST, (status: number) => status === 403],
  ])('allows no other page in a preflight to %s', async (host, isExpected) => {
    const { status, headers } = await server()
      .options('/openings/1/mark')
      .set('Host', host)
      .set('Origin', 'http://other-page.example.com:3000')
      .set('Access-Control-Request-Method', 'PUT')
      .set('Access-Control-Request-Headers', 'x-job-radar,content-type');
    expect(isExpected(status)).toBe(true);
    expect(
      Object.keys(headers as object).filter((name) =>
        name.startsWith('access-control-'),
      ),
    ).toEqual([]);
  });
});
