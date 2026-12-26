// The shapes of the API that the panel uses. Times are ISO 8601, in UTC.

export interface SourceRun {
  /** `empty` when a site suddenly showed no openings. */
  status: 'ok' | 'failed' | 'empty';
  finishedAt: string;
}

/** A site that the API reads. */
export interface Source {
  id: string;
  name: string;
  enabled: boolean;
  lastRun: SourceRun | null;
  /** Null when it is off. In the past when it is about to be read. */
  nextRunAt: string | null;
}
