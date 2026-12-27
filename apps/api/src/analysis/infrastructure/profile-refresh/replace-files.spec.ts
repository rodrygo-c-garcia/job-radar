import {
  chmod,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { replaceFiles } from './replace-files.js';

describe('replaceFiles', () => {
  let folder: string;

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'job-radar-replace-'));
  });

  afterEach(async () => {
    await rm(folder, { recursive: true });
  });

  const path = (name: string) => join(folder, name);
  const text = (name: string) => readFile(path(name), 'utf8');
  const mode = async (name: string) => (await stat(path(name))).mode & 0o777;
  const twoFiles = () => [
    { path: path('a'), text: 'new a' },
    { path: path('b'), text: 'new b' },
  ];

  it('moves each file into place, complete and from the same folder', async () => {
    const moves: string[] = [];
    await writeFile(path('a'), 'old a');
    await replaceFiles(twoFiles(), async (from, to) => {
      expect(await readFile(from, 'utf8')).toBe(`new ${basename(String(to))}`);
      expect(String(from).startsWith(folder)).toBe(true);
      moves.push(String(to));
      await rename(from, to);
    });
    expect(moves).toEqual([path('a'), path('b')]);
    expect(await text('a')).toBe('new a');
    expect(await text('b')).toBe('new b');
    expect(await readdir(folder)).toEqual(['a', 'b']);
  });

  it('keeps the permissions, and a new file is only for its owner', async () => {
    await writeFile(path('a'), 'old a');
    await chmod(path('a'), 0o664);
    await replaceFiles(twoFiles());
    expect(await mode('a')).toBe(0o664);
    expect(await mode('b')).toBe(0o600);
  });

  it('puts everything back when a file cannot be moved', async () => {
    await writeFile(path('b'), 'old b');
    await chmod(path('b'), 0o640);
    const files = [
      { path: path('b'), text: 'new b' },
      { path: path('a'), text: 'new a' },
      { path: path('c'), text: 'new c' },
    ];
    const move = async (from: string, to: string) => {
      if (to === path('c')) throw new Error('no space');
      await rename(from, to);
    };
    await expect(replaceFiles(files, move)).rejects.toThrow('no space');
    expect(await readdir(folder)).toEqual(['b']);
    expect(await text('b')).toBe('old b');
    expect(await mode('b')).toBe(0o640);
  });

  it('touches nothing when one of them is not a file', async () => {
    await writeFile(path('a'), 'old a');
    await mkdir(path('b'));
    await expect(replaceFiles(twoFiles())).rejects.toThrow('b is not a file');
    expect(await text('a')).toBe('old a');
    expect(await readdir(folder)).toEqual(['a', 'b']);
  });
});
