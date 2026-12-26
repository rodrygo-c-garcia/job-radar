export type ProfileSourceName = 'profile' | 'cv' | 'portfolio';

/** The private files of the candidate. A wrong one turns off only the analysis. */
export class ProfileFileError extends Error {
  override readonly name = 'ProfileFileError';

  /** The problem names fields, never their values: it goes to the log. */
  constructor(source: ProfileSourceName, problem: string) {
    super(`${profileFileName(source)}: ${problem}`);
  }
}

export function profileFileName(source: ProfileSourceName): string {
  return `${source}.local.json`;
}
