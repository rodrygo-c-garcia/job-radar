import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import type { ProfileReader } from '../application/ports/profile-reader.port.js';
import type { ProfileSources } from '../domain/candidate-profile.js';
import {
  ProfileFileError,
  profileFileName,
  type ProfileSourceName,
} from '../domain/profile-file-error.js';
import {
  cvSchema,
  portfolioSchema,
  profileSchema,
} from './profile-files.schema.js';

/** Reads the three private files of a folder. */
export class JsonProfileReader implements ProfileReader {
  constructor(private readonly folder: string) {}

  async read(): Promise<ProfileSources | null> {
    const files = {
      profile: await this.readText('profile'),
      cv: await this.readText('cv'),
      portfolio: await this.readText('portfolio'),
    };
    const missing = (['profile', 'cv', 'portfolio'] as const).filter(
      (source) => files[source] === null,
    );
    if (missing.length === 3) return null;
    if (missing.length > 0) {
      throw new Error(
        `The candidate profile needs its three files, and this is missing: ${missing.map(profileFileName).join(', ')}`,
      );
    }
    return {
      profile: parse('profile', files.profile, profileSchema),
      cv: parse('cv', files.cv, cvSchema),
      portfolio: parse('portfolio', files.portfolio, portfolioSchema),
    };
  }

  /** Null when the file does not exist. */
  private async readText(source: ProfileSourceName): Promise<string | null> {
    try {
      return await readFile(join(this.folder, profileFileName(source)), 'utf8');
    } catch (error) {
      const code = error instanceof Error && 'code' in error ? error.code : '';
      if (code === 'ENOENT') return null;
      throw new ProfileFileError(source, `it cannot be read (${String(code)})`);
    }
  }
}

function parse<T>(
  source: ProfileSourceName,
  text: string | null,
  schema: z.ZodType<T>,
): T {
  const result = schema.safeParse(parseJson(source, text ?? ''));
  if (result.success) return result.data;
  // Only the field and the reason, which never has the value.
  const problems = result.error.issues.map(
    ({ path, message }) => `  ${path.join('.') || 'the file'}: ${message}`,
  );
  throw new ProfileFileError(source, `wrong shape\n${problems.join('\n')}`);
}

function parseJson(source: ProfileSourceName, text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // The original error quotes a piece of the file.
    throw new ProfileFileError(source, 'it is not valid JSON');
  }
}
