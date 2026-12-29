import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildCandidateProfile,
  serializeProfile,
} from '../domain/candidate-profile.js';
import { JsonProfileReader } from './json-profile.reader.js';

const examples = join(import.meta.dirname, '../../../../../config');
const names = ['profile', 'cv', 'portfolio'] as const;
type Name = (typeof names)[number];
// The tests change any part of a file, also with a wrong shape.
// oxlint-disable-next-line typescript/no-explicit-any
type Content = any;

describe('JsonProfileReader', () => {
  let folder: string;

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'job-radar-profile-'));
  });

  afterEach(async () => {
    await rm(folder, { recursive: true });
  });

  const read = () => new JsonProfileReader(folder).read();
  const write = (name: Name, text: string) =>
    writeFile(join(folder, `${name}.local.json`), text);

  /** As docs/profile.md says to start, and then with a change in one file. */
  async function copyExamples(
    changed?: Name,
    change: (content: Content) => void = () => {},
  ): Promise<void> {
    for (const name of names) {
      const example = join(examples, `${name}.example.json`);
      const content: Content = JSON.parse(await readFile(example, 'utf8'));
      if (name === changed) change(content);
      await write(name, JSON.stringify(content));
    }
  }

  async function messageOfRead(): Promise<string> {
    const error: unknown = await read().catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).cause).toBeUndefined();
    return (error as Error).message;
  }

  it('gives nothing without files, or without their folder', async () => {
    expect(await read()).toBeNull();
    await rm(folder, { recursive: true });
    expect(await read()).toBeNull();
    await mkdir(folder);
  });

  it('reads the committed examples, which make a profile', async () => {
    await copyExamples();
    const { profile } = buildCandidateProfile((await read())!);
    expect(profile.cases.length).toBeGreaterThan(0);
    expect(profile.cases.some(({ planned }) => planned.length > 0)).toBe(true);
    expect(profile.notConfirmed.length).toBeGreaterThan(0);
    expect(profile.experience.length).toBeGreaterThan(0);
  });

  it('reads neverSend, which is optional', async () => {
    await copyExamples();
    expect((await read())?.profile.neverSend?.length).toBeGreaterThan(0);
    await copyExamples('profile', (content) => delete content.neverSend);
    expect((await read())?.profile).not.toHaveProperty('neverSend');
  });

  it('accepts a whole working life', async () => {
    await copyExamples(
      'profile',
      (content) => (content.yearsOfExperience = 60),
    );
    expect((await read())?.profile.yearsOfExperience).toBe(60);
  });

  it('drops every field that is not used', async () => {
    await copyExamples();
    const expected = await read();
    const secret = 'ana@example.com';

    for (const name of names) {
      await copyExamples(name, (content) => {
        content.note = secret;
        content.email = secret;
        if (name === 'profile') content.languages.note = secret;
        if (name === 'portfolio') {
          content.cases[0].note = secret;
          content.cases[0].decisions[0].note = secret;
        }
        if (name === 'cv') {
          content.headline = secret;
          content.languages = [secret];
          content.experience[0].phone = secret;
          content.education[0].note = secret;
          content.skills[0].note = secret;
        }
      });
      const sources = await read();
      expect(sources).toEqual(expected);
      const { profile } = buildCandidateProfile(sources!);
      expect(serializeProfile(profile)).not.toContain(secret);
    }
  });

  it.each(names)('says that only %s is missing', async (missing) => {
    for (const name of names) if (name !== missing) await write(name, '{}');
    expect(await messageOfRead()).toBe(
      `The candidate profile needs its three files, and this is missing: ${missing}.local.json`,
    );
  });

  it('names the two that are missing', async () => {
    await write('cv', '{}');
    expect(await messageOfRead()).toMatch(
      /missing: profile\.local\.json, portfolio\.local\.json$/,
    );
  });

  it.each<[Name, string, (content: Content) => void]>([
    ['profile', 'yearsOfExperience', (c) => (c.yearsOfExperience = 'hunter2')],
    [
      'profile',
      'languages.english',
      (c) => (c.languages.english = ['hunter2']),
    ],
    ['profile', 'yearsOfExperience', (c) => (c.yearsOfExperience = 2022)],
    ['profile', 'neverSend.0', (c) => (c.neverSend = [22])],
    ['profile', 'strong', (c) => (c.strong = 'hunter2')],
    ['profile', 'notConfirmed', (c) => delete c.notConfirmed],
    ['cv', 'experience.0.stack', (c) => (c.experience[0].stack = ['hunter2'])],
    ['cv', 'skills.0.value', (c) => (c.skills[0].value = { hunter2: 1 })],
    ['cv', 'education.0.title', (c) => (c.education[0].title = ' ')],
    ['portfolio', 'cases.0.url', (c) => (c.cases[0].url = 'hunter2')],
    ['portfolio', 'cases.0.url', (c) => (c.cases[0].url = 'ftp://hunter2/')],
    ['portfolio', 'cases.0.testing', (c) => (c.cases[0].testing = false)],
    [
      'portfolio',
      'cases.0.decisions.0.why',
      (c) => (c.cases[0].decisions[0].why = 22),
    ],
  ])(
    'refuses %s with a wrong %s, without its value',
    async (name, field, change) => {
      await copyExamples(name, change);
      const message = await messageOfRead();
      expect(message).toMatch(`${name}.local.json: wrong shape\n`);
      expect(message).toContain(`${field}: `);
      expect(message).not.toMatch(/hunter2|22/);
    },
  );

  it('names all the wrong fields of a file', async () => {
    await copyExamples('profile', (content) => {
      delete content.target;
      content.cities = [1];
    });
    const message = await messageOfRead();
    expect(message).toMatch(/target: /);
    expect(message).toMatch(/cities\.0: /);
  });

  it.each(['[]', '"hunter2"', 'null'])(
    'refuses a file with %s',
    async (text) => {
      await copyExamples();
      await write('cv', text);
      const message = await messageOfRead();
      expect(message).toMatch(/^cv\.local\.json: wrong shape/);
      expect(message).not.toMatch(/hunter2/);
    },
  );

  it('refuses a file that is not JSON, without a piece of it', async () => {
    await copyExamples();
    await write('cv', '{"headline": hunter2}');
    expect(await messageOfRead()).toBe('cv.local.json: it is not valid JSON');
  });

  it('refuses a file that cannot be read', async () => {
    await copyExamples();
    await rm(join(folder, 'cv.local.json'));
    await mkdir(join(folder, 'cv.local.json'));
    expect(await messageOfRead()).toBe(
      'cv.local.json: it cannot be read (EISDIR)',
    );
  });
});
