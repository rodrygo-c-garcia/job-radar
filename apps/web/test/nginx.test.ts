/**
 * Which names the panel answers to, asked to the real image. It needs Docker,
 * so it is not a part of `pnpm check`: run it with `pnpm test:nginx`.
 */
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { type IncomingHttpHeaders, request } from 'node:http';
import { connect } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const REPOSITORY = fileURLToPath(new URL('../../..', import.meta.url));
const IMAGE = 'job-radar-web:trial';
const NAME = 'job-radar-trial';
const PUBLIC_HOST = 'radar.example.com';
const ACCESS = { 'Cf-Access-Jwt-Assertion': 'invented.token.here' };

/** The ports of this computer for the panel without and with a public name. */
const LOCAL_ONLY = 4390;
const WITH_PUBLIC_HOST = 4391;

/** Says what it received. Its log has a line for each request. */
const FAKE_API = `
  require('node:http').createServer((request, response) => {
    console.log(request.method, request.url);
    response.end(JSON.stringify({
      method: request.method, url: request.url, headers: request.headers,
    }));
  }).listen(3000, () => console.log('ready'));
`;

interface Answer {
  status: number;
  headers: IncomingHttpHeaders;
  body: string;
}

interface Question {
  path?: string;
  method?: string;
  headers?: Record<string, string>;
}

function docker(...args: string[]): string {
  const { status, stdout, stderr } = spawnSync('docker', args, {
    cwd: REPOSITORY,
    encoding: 'utf8',
  });
  assert.equal(status, 0, `docker ${args[0]}: ${stderr}`);
  return stdout + stderr;
}

/** Null when nginx closes the connection without an answer. */
function ask(
  port: number,
  host: string,
  { path = '/', method = 'GET', headers = {} }: Question = {},
): Promise<Answer | null> {
  return new Promise((resolve, reject) => {
    const asked = request(
      {
        host: '127.0.0.1',
        port,
        path,
        method,
        agent: false,
        headers: { Host: host, ...headers },
      },
      (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (text: string) => (body += text));
        response.on('end', () =>
          resolve({
            status: response.statusCode ?? 0,
            headers: response.headers,
            body,
          }),
        );
      },
    );
    asked.on('error', (error: NodeJS.ErrnoException) =>
      error.message === 'socket hang up' ? resolve(null) : reject(error),
    );
    asked.end();
  });
}

/** For the requests that `node:http` does not write. All that it answers. */
function askRaw(port: number, ...lines: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    let answer = '';
    const socket = connect(port, '127.0.0.1', () =>
      socket.write([...lines, 'Connection: close', '', ''].join('\r\n')),
    );
    socket.on('data', (data) => (answer += data.toString()));
    socket.on('error', reject);
    socket.on('close', () => resolve(answer));
  });
}

function startPanel(name: string, port: number, ...options: string[]): void {
  docker(
    ...['run', '-d', '--name', `${NAME}-${name}`, '--network', NAME],
    ...['-p', `127.0.0.1:${port}:8080`, ...options, IMAGE],
  );
}

async function waitFor(isReady: () => Promise<boolean>): Promise<void> {
  for (let tries = 0; tries < 50; tries++) {
    if (await isReady()) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  assert.fail('A container did not start in 10 seconds');
}

const answers = (port: number) =>
  ask(port, 'localhost').then(
    (answer) => answer?.status === 200,
    () => false,
  );

const apiLog = () => docker('logs', `${NAME}-api`);

/** The address of a script, whose name has a hash. */
async function assetPath(port: number): Promise<string> {
  const index = await ask(port, 'localhost');
  const [, name] = /src="([^"]+\.js)"/.exec(index?.body ?? '') ?? [];
  assert.ok(name, 'The index has no script');
  return `/${name}`;
}

function removeAll(): void {
  const { stdout } = spawnSync(
    'docker',
    ['ps', '-aq', '--filter', `name=^${NAME}-`],
    { encoding: 'utf8' },
  );
  const ids = stdout.split('\n').filter(Boolean);
  if (ids.length) spawnSync('docker', ['rm', '-f', ...ids]);
  spawnSync('docker', ['network', 'rm', NAME]);
}

before(async () => {
  removeAll();
  docker('build', '-q', '-t', IMAGE, '-f', 'apps/web/Dockerfile', '.');
  docker('network', 'create', NAME);
  docker(
    ...['run', '-d', '--name', `${NAME}-api`, '--network', NAME],
    ...['--network-alias', 'api', 'node:24-alpine', 'node', '-e', FAKE_API],
  );
  startPanel('local', LOCAL_ONLY);
  startPanel(
    'public',
    WITH_PUBLIC_HOST,
    ...['-e', `PUBLIC_HOST=${PUBLIC_HOST}`],
  );
  await waitFor(() => Promise.resolve(apiLog().includes('ready')));
  await waitFor(() => answers(LOCAL_ONLY));
  await waitFor(() => answers(WITH_PUBLIC_HOST));
});

after(() => {
  removeAll();
  spawnSync('docker', ['image', 'rm', IMAGE]);
});

for (const [title, port] of [
  ['without PUBLIC_HOST', LOCAL_ONLY],
  ['with PUBLIC_HOST', WITH_PUBLIC_HOST],
] as const) {
  describe(title, () => {
    for (const host of ['localhost', '127.0.0.1', `localhost:${port}`]) {
      it(`answers to ${host} without the header of Access`, async () => {
        const asset = await assetPath(port);
        for (const path of ['/', '/vacantes/1', asset, '/api/sources']) {
          assert.equal((await ask(port, host, { path }))?.status, 200, path);
        }
      });
    }

    for (const host of [
      'evil.example.com',
      'example.com',
      `${PUBLIC_HOST}.evil.com`,
      `a.${PUBLIC_HOST}`,
      'localhost.evil.com',
      '192.168.0.10',
      'api',
      '_',
    ]) {
      it(`closes the connection for "${host}"`, async () => {
        const url = `/api/closed-${port}`;
        for (const path of ['/', url]) {
          assert.equal(await ask(port, host, { path, headers: ACCESS }), null);
        }
        assert.ok(!apiLog().includes(`closed-${port}`));
      });
    }

    it('answers nothing without a name', async () => {
      assert.equal(await askRaw(port, 'GET / HTTP/1.0'), '');
      const refused = /^HTTP\/1\.1 400 /;
      assert.match(await askRaw(port, 'GET / HTTP/1.1'), refused);
      assert.match(await askRaw(port, 'GET / HTTP/1.1', 'Host:'), refused);
    });

    it('sends its own name to the API, and nothing of Access', async () => {
      const answer = await ask(port, 'localhost', {
        path: '/api/openings/1/mark?a=b',
        method: 'PUT',
        headers: {
          'X-Job-Radar': 'panel',
          Cookie: 'CF_Authorization=secret',
          ...ACCESS,
        },
      });
      const { method, url, headers } = JSON.parse(answer?.body ?? '') as {
        method: string;
        url: string;
        headers: Record<string, string>;
      };
      assert.equal(method, 'PUT');
      assert.equal(url, '/openings/1/mark?a=b');
      assert.equal(headers['host'], 'api:3000');
      assert.equal(headers['x-job-radar'], 'panel');
      assert.equal(headers['cookie'], undefined);
      assert.equal(headers['cf-access-jwt-assertion'], undefined);
    });
  });
}

describe('without PUBLIC_HOST', () => {
  it('closes the connection for a public name', async () => {
    assert.equal(await ask(LOCAL_ONLY, PUBLIC_HOST, { headers: ACCESS }), null);
  });

  it('is the same when it is empty', () => {
    const config = docker('exec', `${NAME}-local`, 'nginx', '-T');
    const empty = docker(
      ...['run', '--rm', '-e', 'PUBLIC_HOST=', '--name', `${NAME}-empty`],
      ...[IMAGE, 'nginx', '-T'],
    );
    const names = (text: string) => text.match(/^\s*server_name .*$/gm);
    assert.deepEqual(names(empty), names(config));
    assert.equal(names(config)?.length, 2);
  });
});

describe('the public name', () => {
  for (const [title, headers] of [
    ['without the header of Access', {}],
    ['with it empty', { 'Cf-Access-Jwt-Assertion': '' }],
    ['with only spaces', { 'Cf-Access-Jwt-Assertion': '  ' }],
    ['with underscores in its name', { Cf_Access_Jwt_Assertion: 'a.b.c' }],
    ['with only the cookie of Access', { Cookie: 'CF_Authorization=a.b.c' }],
    ['with a forwarded local name', { 'X-Forwarded-Host': 'localhost' }],
  ] as [string, Record<string, string>][]) {
    it(`answers 403 to everything ${title}`, async () => {
      const asset = await assetPath(WITH_PUBLIC_HOST);
      for (const host of [
        PUBLIC_HOST,
        'RADAR.Example.com',
        `${PUBLIC_HOST}:443`,
        `${PUBLIC_HOST}.`,
      ]) {
        for (const path of [
          '/',
          '/vacantes',
          '/index.html',
          '/missing.png',
          asset,
          '/api/refused',
          '/%61pi/refused',
          '//api/refused',
          '/x/../api/refused',
        ]) {
          const answer = await ask(WITH_PUBLIC_HOST, host, { path, headers });
          assert.equal(answer?.status, 403, `${host} ${path}`);
          assert.ok(!answer.body.includes('app-root'));
        }
        for (const method of ['HEAD', 'POST', 'PUT', 'DELETE', 'OPTIONS']) {
          const answer = await ask(WITH_PUBLIC_HOST, host, {
            method,
            path: '/api/refused',
            headers: { 'X-Job-Radar': 'panel', ...headers },
          });
          assert.equal(answer?.status, 403, `${method} ${host}`);
        }
      }
      assert.ok(!apiLog().includes('refused'));
    });
  }

  it('answers with the header of Access', async () => {
    const asset = await assetPath(WITH_PUBLIC_HOST);
    for (const path of ['/', '/vacantes/1', asset, '/api/sources']) {
      const answer = await ask(WITH_PUBLIC_HOST, PUBLIC_HOST, {
        path,
        headers: ACCESS,
      });
      assert.equal(answer?.status, 200, path);
    }
  });

  it('is not mistaken for a local one', async () => {
    const twice = await askRaw(
      WITH_PUBLIC_HOST,
      ...['GET /api/refused HTTP/1.1', `Host: ${PUBLIC_HOST}`],
      'Host: localhost',
    );
    assert.match(twice, /^HTTP\/1\.1 400 /);
    const fullAddress = await askRaw(
      WITH_PUBLIC_HOST,
      ...[`GET http://${PUBLIC_HOST}/api/refused HTTP/1.1`, 'Host: localhost'],
    );
    assert.match(fullAddress, /^HTTP\/1\.1 403 /);
    const localFirst = await askRaw(
      WITH_PUBLIC_HOST,
      ...['GET /api/refused HTTP/1.1', 'Host: localhost'],
      `Host: ${PUBLIC_HOST}`,
    );
    assert.match(localFirst, /^HTTP\/1\.1 400 /);
    const dotAndPort = await askRaw(
      WITH_PUBLIC_HOST,
      ...['GET /api/refused HTTP/1.1', `Host: ${PUBLIC_HOST}.:80`],
    );
    assert.match(dotAndPort, /^HTTP\/1\.1 403 /);
    const oldVersion = await askRaw(
      WITH_PUBLIC_HOST,
      ...['GET /api/refused HTTP/1.0', `Host: ${PUBLIC_HOST}`],
    );
    assert.match(oldVersion, /^HTTP\/1\.1 403 /);
    assert.ok(!apiLog().includes('refused'));
  });

  it('keeps the write header and the name that the API accepts', async () => {
    const answer = await ask(WITH_PUBLIC_HOST, PUBLIC_HOST, {
      path: '/api/sources/one/runs',
      method: 'POST',
      headers: { 'X-Job-Radar': 'panel', ...ACCESS },
    });
    const { headers } = JSON.parse(answer?.body ?? '') as {
      headers: Record<string, string>;
    };
    assert.equal(headers['host'], 'api:3000');
    assert.equal(headers['x-job-radar'], 'panel');
  });

  it('writes no cookie nor token in the log', async () => {
    await ask(WITH_PUBLIC_HOST, PUBLIC_HOST, {
      path: '/api/logged',
      headers: {
        Cookie: 'CF_Authorization=cookie-secret',
        'Cf-Access-Jwt-Assertion': 'token-secret',
      },
    });
    await waitFor(() =>
      Promise.resolve(docker('logs', `${NAME}-public`).includes('/api/logged')),
    );
    assert.ok(!docker('logs', `${NAME}-public`).includes('-secret'));
  });
});

describe('a wrong PUBLIC_HOST stops the container', { concurrency: 6 }, () => {
  const LONG = 'a'.repeat(64);
  const wrong = [
    ' ',
    '*',
    '_',
    '.',
    '*.example.com',
    '.example.com',
    'radar.example.*',
    '~^.*$',
    '~.',
    'radar.example.com evil.com',
    ' radar.example.com',
    'radar.example.com\nevil.com',
    'radar.example.com\n',
    'radar.example.com;',
    'radar.example.com; listen 9000',
    'radar.example.com:443',
    'https://radar.example.com',
    'radar.example.com/panel',
    'radar.example.com.',
    'radar..example.com',
    '-radar.example.com',
    'radar-.example.com',
    '"radar.example.com"',
    '$host',
    '${host}',
    'radar_one.example.com',
    'ñandu.example.com',
    'localhost',
    '127.0.0.1',
    '192.168.0.10',
    '[::1]',
    'radar',
    `${LONG}.example.com`,
    `${'abcdefg.'.repeat(32)}com`,
  ];
  for (const [index, value] of wrong.entries()) {
    it(JSON.stringify(value).slice(0, 60), async () => {
      const { code, stderr } = await runBriefly(`wrong-${index}`, value);
      assert.equal(code, 1, 'It is still running, or ended in another way');
      assert.match(stderr, /PUBLIC_HOST/);
    });
  }
});

it('a secret in the wrong line of the settings is not in the log', async () => {
  const { code, stderr } = await runBriefly('secret', 'eyJ-invented-token');
  assert.equal(code, 1);
  assert.ok(!stderr.includes('invented-token'));
});

describe('a right PUBLIC_HOST', () => {
  for (const value of [
    'Radar.Example.com',
    'xn--andu-gqa.example.com',
    'a.example.xn--p1ai',
    `${'a'.repeat(63)}.${'b'.repeat(63)}.${'c'.repeat(63)}.example.com`,
  ]) {
    it(`starts with ${value.slice(0, 40)}`, () => {
      docker(
        ...['run', '--rm', '-e', `PUBLIC_HOST=${value}`],
        ...['--name', `${NAME}-right`, IMAGE, 'nginx', '-t'],
      );
    });
  }
});

/** `code` is null when it had to be stopped. */
function runBriefly(
  name: string,
  value: string,
): Promise<{ code: number | null; stderr: string }> {
  const args = ['run', '--rm', '--name', `${NAME}-${name}`];
  return new Promise((resolve) => {
    execFile(
      'docker',
      [...args, '-e', `PUBLIC_HOST=${value}`, IMAGE],
      // A slow disk needs time to create the container.
      { timeout: 30_000 },
      (error, _, stderr) => {
        const code = error ? error.code : 0;
        resolve({ code: typeof code === 'number' ? code : null, stderr });
      },
    );
  });
}
