import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { GetCandidateProfileUseCase } from '../../application/use-cases/get-candidate-profile.use-case.js';
import {
  ProfileFileError,
  profileFileName,
} from '../../domain/profile-file-error.js';
import {
  parseJson,
  parseProfile,
  readProfileTexts,
  type ProfileTexts,
} from '../json-profile.reader.js';
import { changedFields, isObject } from './changed-fields.js';
import {
  CASES_FILE,
  copyCases,
  copyCv,
  CV_FILE,
  readSite,
  SITE_FILE,
} from './portfolio-copy.js';
import { replaceFiles } from './replace-files.js';

export interface RefreshOptions {
  portfolioFolder: string;
  /** Where the private files are. */
  configFolder: string;
  /** Without it, only shows what would change. */
  write: boolean;
  /** Gives the `cases` of a TypeScript file of the portfolio. */
  loadCases: (path: string) => Promise<unknown>;
  print: (line: string) => void;
}

/** The files that are copies. `profile.local.json` is written by hand. */
const COPIES = ['cv', 'portfolio'] as const;
type CopyName = (typeof COPIES)[number];

/**
 * Brings the private copies up to date with the portfolio. Any problem is an
 * error, with nothing written. What it prints, and its errors, name files and
 * fields and never have a text of them.
 */
export async function refreshProfile({
  portfolioFolder,
  configFolder,
  write,
  loadCases,
  print,
}: RefreshOptions): Promise<void> {
  const copies = await readPortfolio(portfolioFolder, loadCases);
  const current = await readProfileTexts(configFolder);

  const next = { ...current };
  const changed: CopyName[] = [];
  for (const name of COPIES) {
    const before = readCurrent(name, current[name]);
    // The note is of the private file, so it stays.
    const after = {
      ...('note' in before && { note: before.note }),
      ...copies[name],
    };
    const changes = changedFields(before, after);
    if (changes.length === 0) continue;
    changed.push(name);
    next[name] = `${JSON.stringify(after, null, 2)}\n`;
    print(profileFileName(name));
    for (const { kind, field } of changes) {
      print(`  ${kind.padEnd(7)}  ${field}`);
    }
  }

  const version = await versionOf(next).catch((error: unknown) => {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Nothing was written, because the analysis would be off with this:\n${reason}`,
    );
  });
  if (changed.length === 0) {
    print('Nothing changes.');
    return;
  }
  if (!write) {
    print('Nothing was written. To write it: pnpm profile:refresh --write');
    return;
  }

  // The app does not read the previous ones, and git ignores them.
  const previous = changed.flatMap((name) => {
    const text = current[name];
    return text === null ? [] : [{ name: `${name}.previous.local.json`, text }];
  });
  await replaceFiles([
    ...previous.map(({ name, text }) => ({
      path: join(configFolder, name),
      text,
    })),
    ...changed.map((name) => ({
      path: join(configFolder, profileFileName(name)),
      text: next[name] ?? '',
    })),
  ]);

  print(
    previous.length > 0
      ? `Written. The previous version is in ${previous.map(({ name }) => name).join(', ')}`
      : 'Written.',
  );
  const wasSent = await versionOf(current).catch(() => null);
  print(
    version === wasSent
      ? 'Restart the API to use it. Nothing that is sent to the AI changed, so no opening will be analyzed again.'
      : 'Restart the API to use it. Every open opening will be analyzed again, which has a small cost.',
  );
}

async function readPortfolio(
  folder: string,
  loadCases: RefreshOptions['loadCases'],
): Promise<Record<CopyName, object>> {
  const cv = copyCv(parseSource(await readSource(folder, CV_FILE)));
  const site = readSite(await readSource(folder, SITE_FILE));
  const source = await loadCases(join(folder, CASES_FILE)).catch(
    (error: unknown) => {
      // Its message can quote a piece of the file.
      throw new Error(`${CASES_FILE}: it cannot be loaded (${kindOf(error)})`);
    },
  );
  return { cv, portfolio: { cases: copyCases(source, site) } };
}

async function readSource(folder: string, file: string): Promise<string> {
  try {
    return await readFile(join(folder, file), 'utf8');
  } catch (error) {
    throw new Error(`${file}: it cannot be read (${kindOf(error)})`);
  }
}

function parseSource(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // The original error quotes a piece of the file.
    throw new Error(`${CV_FILE}: it is not valid JSON`);
  }
}

/** The private file as it is, or empty when it does not exist. */
function readCurrent(
  name: CopyName,
  text: string | null,
): Record<string, unknown> {
  if (text === null) return {};
  const content = parseJson(name, text);
  if (!isObject(content))
    throw new ProfileFileError(name, 'it is not an object');
  return content;
}

/** The version that the API would give to these files, with all its checks. */
async function versionOf(files: ProfileTexts): Promise<string | undefined> {
  const reader = { read: () => Promise.resolve(parseProfile(files)) };
  return (await new GetCandidateProfileUseCase(reader).execute())?.version;
}

function kindOf(error: unknown): string {
  if (!(error instanceof Error)) return 'unknown error';
  return 'code' in error ? String(error.code) : error.name;
}
