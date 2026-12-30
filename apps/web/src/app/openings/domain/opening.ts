// The shapes of the API that the panel uses. Times are ISO 8601, in UTC.

export type OpeningStatus = 'open' | 'closed';

/** What the desk and the detail know of every opening. */
export interface Opening {
  id: number;
  title: string;
  company: string;
  location: string;
  /** ISO code of the job, or of its company when nothing says one. */
  country: string;
  /** Every country where it is or can be done, with that one. */
  countries: string[];
  /** `latam` when it is remote for several countries of the region. */
  region: 'latam' | null;
  /** What its site says as data, which goes before what the AI understands. */
  acceptsBolivia: 'yes' | 'no' | 'unknown';
  remote: boolean;
  /** The original posting. */
  url: string;
  /** When this posting was published. Null when its site does not say it. */
  postedAt: string | null;
  /** When the radar found it. */
  firstSeenAt: string;
  closesAt: string | null;
  acceptedPlace: boolean;
  /** His main cities that the place belongs to: a town is its city. */
  acceptedCities: string[];
  status: OpeningStatus;
}

/** One of the list of openings, which says the site that published it. */
export interface ListedOpening extends Opening {
  sourceId: string;
}

export type MatchLevel = 'apply' | 'try' | 'low';

/** The highest score that something allows. The API can add names. */
export interface Brake {
  name: string;
  limit: number;
}

/** How and from where a job can be done. The API can add values. */
export interface Workplace {
  /** `remote`, `hybrid`, `on-site` or `unknown`. */
  mode: string;
  /** `yes`, `no` or `unknown`. */
  fromBolivia: string;
  /** The words of the posting that say it. Empty when it says nothing. */
  evidence: string;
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
  /** Null in an analysis made before the AI was asked for it. */
  workplace: Workplace | null;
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
  /** Null when its site does not say it. */
  postedAt: string | null;
}

/** An opening with all its postings, which share one mark. */
export interface Job {
  opening: Opening;
  /** Null until the AI reads it. */
  match: Match | null;
  mark: Mark;
  sameJob: Posting[];
}
