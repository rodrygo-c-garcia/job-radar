import {
  chmod,
  copyFile,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JsonProfileReader } from '../json-profile.reader.js';
import { refreshProfile } from './refresh-profile.js';

const examples = join(import.meta.dirname, '../../../../../../config');
// Invented people. The tests change any part of a file.
// oxlint-disable-next-line typescript/no-explicit-any
type Content = any;

describe('refreshProfile', () => {
  let folder: string;
  let config: string;
  let cv: Content;
  let cases: Content[];

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'job-radar-refresh-'));
    config = join(folder, 'config');
    await mkdir(config);
    await mkdir(join(folder, 'portfolio/cv/data'), { recursive: true });
    await writeFile(
      join(folder, 'portfolio/astro.config.mjs'),
      "export default {\n  site: 'https://ana.example.com',\n};",
    );
    for (const name of ['profile', 'cv', 'portfolio']) {
      await copyFile(
        join(examples, `${name}.example.json`),
        join(config, `${name}.local.json`),
      );
    }
    cv = {
      ...(await readConfig('cv.local.json')),
      note: 'a note of the source',
      lang: 'es',
      headline: 'Desarrolladora',
      languages: ['Español'],
      name: 'Ana Inventada',
      contact: { email: 'ana@example.com' },
    };
    const { cases: copies } = await readConfig('portfolio.local.json');
    cases = copies.map((item: Content) => ({
      slug: 'inventario-simple',
      name: item.name,
      year: item.year,
      stack: item.stack,
      stackFuture: item.planned,
      text: { es: { ...item } },
    }));
  });

  afterEach(async () => {
    await rm(folder, { recursive: true });
  });

  const readConfig = async (name: string): Promise<Content> =>
    JSON.parse(await readFile(join(config, name), 'utf8'));

  async function run(write: boolean): Promise<string> {
    await writeFile(
      join(folder, 'portfolio/cv/data/es.json'),
      JSON.stringify(cv),
    );
    const lines: string[] = [];
    const error: unknown = await refreshProfile({
      portfolioFolder: join(folder, 'portfolio'),
      configFolder: config,
      write,
      loadCases: async (path) => {
        expect(path).toBe(join(folder, 'portfolio/src/data/cases.ts'));
        return cases;
      },
      print: (line) => lines.push(line),
    }).catch((reason: unknown) => reason);
    if (error) lines.push(`ERROR ${(error as Error).message}`);
    return lines.join('\n');
  }

  /** Every file of `config` with its text. */
  async function snapshot(): Promise<Record<string, string>> {
    const names = await readdir(config);
    const texts = await Promise.all(
      names.map((name) => readFile(join(config, name), 'utf8')),
    );
    return Object.fromEntries(names.map((name, i) => [name, texts[i]!]));
  }

  it('only shows the names of what would change', async () => {
    const before = await snapshot();
    cv.experience[0].bullets = ['hunter2'];
    expect(await run(false)).toBe(
      [
        'cv.local.json',
        '  added    lang',
        '  added    headline',
        '  changed  experience[0].bullets',
        '  added    languages',
        'portfolio.local.json',
        '  changed  cases[0].url',
        'Nothing was written. To write it: pnpm profile:refresh --write',
      ].join('\n'),
    );
    expect(await snapshot()).toEqual(before);
  });

  it('writes the allowed fields, keeps each note and says what comes next', async () => {
    const before = await snapshot();
    cv.experience[0].bullets = ['Una **API** nueva.'];
    const output = await run(true);
    expect(output).toMatch(
      /The previous version is in cv\.previous\.local\.json, portfolio\.previous\.local\.json/,
    );
    expect(output).toMatch(
      /Restart the API to use it\. Every open opening will be analyzed again, which has a small cost\.$/,
    );

    const after = await snapshot();
    const written = JSON.parse(after['cv.local.json']!);
    expect(Object.keys(written)).toEqual([
      'note',
      'lang',
      'headline',
      'experience',
      'education',
      'skills',
      'languages',
    ]);
    expect(written.note).toBe(JSON.parse(before['cv.local.json']!).note);
    expect(written.experience[0].bullets).toEqual(['Una **API** nueva.']);
    const portfolio = JSON.parse(after['portfolio.local.json']!);
    expect(portfolio.note).toBe(
      JSON.parse(before['portfolio.local.json']!).note,
    );
    expect(portfolio.cases[0].url).toBe(
      'https://ana.example.com/work/inventario-simple/',
    );
    expect(after['profile.local.json']).toBe(before['profile.local.json']);
    expect(after['cv.previous.local.json']).toBe(before['cv.local.json']);
    expect(after['portfolio.previous.local.json']).toBe(
      before['portfolio.local.json'],
    );
    expect(Object.keys(after)).toHaveLength(5);
    expect(await new JsonProfileReader(config).read()).not.toBeNull();
  });

  it('says that nothing changes, and writes nothing', async () => {
    await run(true);
    const before = await snapshot();
    const { mtimeMs } = await stat(join(config, 'cv.local.json'));
    for (const write of [true, false]) {
      expect(await run(write)).toBe('Nothing changes.');
    }
    expect(await snapshot()).toEqual(before);
    expect((await stat(join(config, 'cv.local.json'))).mtimeMs).toBe(mtimeMs);
  });

  it('writes only the file that changes, and says when the AI does not see it', async () => {
    await run(true);
    const before = await snapshot();
    cv.headline = 'Otra';
    expect(await run(true)).toBe(
      [
        'cv.local.json',
        '  changed  headline',
        'Written. The previous version is in cv.previous.local.json',
        'Restart the API to use it. Nothing that is sent to the AI changed, so no opening will be analyzed again.',
      ].join('\n'),
    );
    const after = await snapshot();
    expect(after['portfolio.previous.local.json']).toBe(
      before['portfolio.previous.local.json'],
    );
    expect(after['cv.previous.local.json']).toBe(before['cv.local.json']);
  });

  it('keeps the permissions, and its copy is only for the owner', async () => {
    await chmod(join(config, 'cv.local.json'), 0o644);
    await run(true);
    const mode = async (name: string) =>
      (await stat(join(config, name))).mode & 0o777;
    expect(await mode('cv.local.json')).toBe(0o644);
    expect(await mode('cv.previous.local.json')).toBe(0o600);
  });

  it('creates a private file that does not exist', async () => {
    await rm(join(config, 'cv.local.json'));
    const output = await run(true);
    expect(output).toContain('  added    experience\n');
    expect(output).toContain(
      'The previous version is in portfolio.previous.local.json\n',
    );
    expect(await readConfig('cv.local.json')).not.toHaveProperty('note');
    expect(await readdir(config)).not.toContain('cv.previous.local.json');
  });

  it.each<[string, () => void]>([
    [
      'cv.local.json: experience.0.bullets.0 has an email',
      () => (cv.experience[0].bullets = ['A hunter2@example.com']),
    ],
    [
      'cv.local.json: education.0.institution has a text of neverSend',
      () => (cv.education[0].institution = 'De Ana Inventada'),
    ],
    [
      'portfolio.local.json: cases.0.summary has a web address',
      () => (cases[0].text.es.summary = 'En https://hunter2.example.com'),
    ],
    [
      'cv.local.json: wrong shape\n  skills.0.value: ',
      () => (cv.skills[0].value = ' '),
    ],
    [
      'cv/data/es.json: wrong shape\n  headline: ',
      () => (cv.headline = { hunter2: 1 }),
    ],
    [
      'src/data/cases.ts: wrong shape\n  cases.0.text.es.role: ',
      () => (cases[0].text.es.role = 2),
    ],
  ])('writes nothing when %s', async (problem, change) => {
    const before = await snapshot();
    change();
    for (const write of [true, false]) {
      const output = await run(write);
      expect(output).toContain('ERROR ');
      expect(output).toContain(problem);
      expect(output).not.toMatch(/hunter2|Ana Inventada/);
    }
    expect(await snapshot()).toEqual(before);
  });

  it('needs the file that is written by hand', async () => {
    await rm(join(config, 'profile.local.json'));
    const before = await snapshot();
    expect(await run(true)).toMatch(/missing: profile\.local\.json$/);
    expect(await snapshot()).toEqual(before);
  });

  it.each([
    ['{"note": hunter2}', 'it is not valid JSON'],
    ['["hunter2"]', 'it is not an object'],
  ])('refuses to replace a private file with %s', async (text, problem) => {
    await writeFile(join(config, 'cv.local.json'), text);
    const before = await snapshot();
    expect(await run(true)).toBe(`ERROR cv.local.json: ${problem}`);
    expect(await snapshot()).toEqual(before);
  });

  it('names the file of the portfolio that it cannot read', async () => {
    await rm(join(folder, 'portfolio/astro.config.mjs'));
    expect(await run(true)).toBe(
      'ERROR astro.config.mjs: it cannot be read (ENOENT)',
    );
  });
});
