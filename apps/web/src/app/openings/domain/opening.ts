// The shapes of the API that the panel uses. Times are ISO 8601, in UTC.

export type OpeningStatus = 'open' | 'closed';

/** What the desk and the detail know of every opening. */
export interface Opening {
  id: number;
  title: string;
  company: string;
  location: string;
  remote: boolean;
  /** The original posting. */
  url: string;
  postedAt: string;
  closesAt: string | null;
  acceptedPlace: boolean;
  status: OpeningStatus;
}

export type MatchLevel = 'apply' | 'try' | 'low';

/** The highest score that something allows. The API can add names. */
export interface Brake {
  name: string;
  limit: number;
}

/** The result of the analysis of one opening. */
export interface Match {
  score: number;
  /** The one that it would have without the brakes. */
  scoreBeforeBrakes: number;
  level: MatchLevel;
  /** In Spanish. It can be empty. */
  reason: string;
  /** The ones that lowered the score, the lowest limit first. */
  brakes: Brake[];
}

export type MarkStatus =
  'new' | 'seen' | 'interested' | 'applied' | 'discarded';

/** What the user thinks of a job. It is not whether it is open. */
export interface Mark {
  status: MarkStatus;
  /** Why it was discarded, or null. */
  reason: string | null;
}

/** Another posting of the same job, in another site. */
export interface Posting {
  openingId: number;
  url: string;
}

/** An opening with all its postings, which share one mark. */
export interface Job {
  opening: Opening;
  /** Null until the AI reads it. */
  match: Match | null;
  mark: Mark;
  sameJob: Posting[];
}
