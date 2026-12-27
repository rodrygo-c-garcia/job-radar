import { randomUUID } from 'node:crypto';
import {
  chmod,
  constants,
  copyFile,
  lstat,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';

export interface NewFile {
  path: string;
  text: string;
}

const ONLY_OWNER = 0o600;

/**
 * Writes all the files or none. What can fail for lack of space is done first,
 * in temporary files of the same folder. Then each one is moved into place, and
 * if one cannot be, the ones already moved are put back.
 */
export async function replaceFiles(
  files: readonly NewFile[],
  move: (from: string, to: string) => Promise<void> = rename,
): Promise<void> {
  const temporary = new Set<string>();
  const moved: { path: string; old: string | null }[] = [];
  const temporaryPath = (path: string) => {
    const name = `${path}.${randomUUID()}.tmp`;
    temporary.add(name);
    return name;
  };
  try {
    const ready: { path: string; next: string; old: string | null }[] = [];
    for (const { path, text } of files) {
      const mode = await modeOf(path);
      const next = temporaryPath(path);
      await writeFile(next, text, {
        flag: 'wx',
        mode: ONLY_OWNER,
        flush: true,
      });
      let old: string | null = null;
      if (mode !== null) {
        await chmod(next, mode);
        old = temporaryPath(path);
        await copyFile(path, old, constants.COPYFILE_EXCL);
        await chmod(old, mode);
      }
      ready.push({ path, next, old });
    }
    for (const { path, next, old } of ready) {
      await move(next, path);
      moved.push({ path, old });
    }
  } catch (error) {
    for (const { path, old } of moved.reverse()) {
      try {
        await (old ? rename(old, path) : rm(path));
      } catch {
        // Its old version is only there, so it must not be cleaned.
        if (old) temporary.delete(old);
        throw new Error(
          `${path} could not be put back${old ? `: its old version is ${old}` : ''}`,
          { cause: error },
        );
      }
    }
    throw error;
  } finally {
    for (const path of temporary) await rm(path, { force: true });
  }
}

/** Null when there is no file. */
async function modeOf(path: string): Promise<number | null> {
  const found = await lstat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (!found) return null;
  // A link would be replaced by a file, and what it points to would stay old.
  if (!found.isFile()) throw new Error(`${path} is not a file`);
  return found.mode & 0o777;
}
