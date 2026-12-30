// The shapes of the API that the panel uses. Times are ISO 8601, in UTC.

export interface SourceRun {
  /** `empty` when a site suddenly showed no openings. */
  status: 'ok' | 'failed' | 'empty';
  finishedAt: string;
  /** Openings on the site, and the ones that were not stored yet. */
  found: number;
  added: number;
}

/** A site that the API reads. */
export interface Source {
  id: string;
  name: string;
  /** ISO code. Null for a site of several countries. */
  country: string | null;
  /** The page of its jobs, when it is not `https://<name>`. */
  url?: string;
  enabled: boolean;
  /** Whatever its result. Null when it was never read. */
  lastRun: SourceRun | null;
  /** Null while it is not down, and when it is off. */
  failingSince: string | null;
  isRunning: boolean;
  /** Null when nobody will read it. In the past when it is about to be read. */
  nextRunAt: string | null;
}
