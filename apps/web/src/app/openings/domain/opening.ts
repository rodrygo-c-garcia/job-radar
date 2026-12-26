// The shapes of the API that the panel uses. Times are ISO 8601, in UTC.

export type OpeningStatus = 'open' | 'closed';

/** What the list and the detail know of every opening. */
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

/** The result of the analysis of one opening. */
export interface Match {
  score: number;
  level: MatchLevel;
  /** In Spanish. It can be empty. */
  reason: string;
}

/** `match` is null until the AI reads the opening. */
export interface ListedOpening {
  opening: Opening;
  match: Match | null;
}
