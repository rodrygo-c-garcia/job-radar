import { execFile } from 'node:child_process';
import {
  copyFile,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const script = join(import.meta.dirname, '../scripts/refresh-profile.ts');
const examples = join(import.meta.dirname, '../../../config');

// An invented portfolio, with the shape of the real one: types, imports
// without extension and a tsconfig that needs packages that are not there.
const portfolio = {
  'tsconfig.json': '{ "extends": "astro/tsconfigs/strict" }',
  'astro.config.mjs': `import { defineConfig } from 'astro/config';
export default defineConfig({
  site: "https://ana.example.com",
});`,
  'cv/data/es.json': JSON.stringify({
    lang: 'es',
    name: 'Ana Inventada',
    contact: { email: 'ana@example.com' },
    headline: 'Desarrolladora',
    experience: [],
    education: [],
    skills: [{ label: 'Backend', value: 'Java' }],
    languages: ['Español'],
  }),
  'src/data/featured.ts': `export type Locale = "es" | "en";
export const split = (stack: string) => stack.split(" · ");`,
  'src/data/cases.ts': `import { split, type Locale } from "./featured";
export type { Locale };
interface Case { slug: string; text: Partial<Record<Locale, unknown>>; [key: string]: unknown }
export const cases: Case[] = [{
  slug: "agenda", name: "Agenda", year: "2025", stack: split("Java · Angular"),
  text: { es: {
    status: "Desplegado", role: "Backend", summary: "Una **agenda**.",
    problem: "Papel.", decisions: [], contribution: ["API"],
    outcome: "En uso.", lessons: "Medir.",
  } },
}];`,
};

describe('the script that refreshes the profile', () => {
  let folder: string;
  let config: string;

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'job-radar-script-'));
    config = join(folder, 'config');
    await mkdir(config);
    for (const name of ['profile', 'cv', 'portfolio']) {
      await copyFile(
        join(examples, `${name}.example.json`),
        join(config, `${name}.local.json`),
      );
    }
    for (const [name, text] of Object.entries(portfolio)) {
      await mkdir(join(folder, 'portfolio', name, '..'), { recursive: true });
      await writeFile(join(folder, 'portfolio', name), text);
    }
  });

  afterEach(async () => {
    await rm(folder, { recursive: true });
  });

  const run = (...options: string[]) =>
    new Promise<{ code: unknown; stdout: string; stderr: string }>((resolve) =>
      execFile(
        process.execPath,
        [script, join(folder, 'portfolio'), ...options],
        { env: { ...process.env, PROFILE_DIR: config } },
        (error, stdout, stderr) =>
          resolve({ code: error ? error.code : 0, stdout, stderr }),
      ),
    );
  const read = (name: string) => readFile(join(config, name), 'utf8');

  it('shows the changes, writes them when it is asked and then finds none', async () => {
    const before = await read('portfolio.local.json');
    const shown = await run();
    expect(shown).toMatchObject({ code: 0, stderr: '' });
    expect(shown.stdout).toContain('  changed  cases[0].name\n');
    expect(shown.stdout).not.toMatch(/Agenda|Ana|agenda/);
    expect(await read('portfolio.local.json')).toBe(before);

    const written = await run('--write');
    expect(written).toMatchObject({ code: 0, stderr: '' });
    expect(written.stdout).toContain('Restart the API');
    expect(JSON.parse(await read('portfolio.local.json'))).toMatchObject({
      cases: [
        {
          name: 'Agenda',
          url: 'https://ana.example.com/work/agenda/',
          stack: ['Java', 'Angular'],
          summary: 'Una agenda.',
        },
      ],
    });
    expect(await read('cv.local.json')).not.toMatch(/Ana|contact/);

    expect(await run('--write')).toEqual({
      code: 0,
      stdout: 'Nothing changes.\n',
      stderr: '',
    });
    // It runs the script three times, and each one starts Node.
  }, 30_000);

  it.each([
    ['is broken', 'export const cases = [hunter2'],
    ['fails', "throw new Error('hunter2');"],
    ['has no cases', 'export const other = 1;'],
  ])('ends with 1 when the file of the cases %s', async (_, text) => {
    await writeFile(join(folder, 'portfolio/src/data/cases.ts'), text);
    const { code, stdout, stderr } = await run('--write');
    expect(code).toBe(1);
    expect(stdout).toBe('');
    expect(stderr).toMatch(/^src\/data\/cases\.ts: /);
    expect(stderr).not.toMatch(/hunter2/);
    expect(await readdir(config)).toHaveLength(3);
  });

  it.each(['--wirte', 'another-folder'])('refuses %s', async (option) => {
    const { code, stdout, stderr } = await run(option, '--write');
    expect(code).toBe(1);
    expect(stdout).toBe('');
    expect(stderr).toContain('pnpm profile:refresh [folder] [--write]');
    expect(await readdir(config)).toHaveLength(3);
  });
});
