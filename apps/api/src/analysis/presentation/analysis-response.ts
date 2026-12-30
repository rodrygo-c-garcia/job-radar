import type { MarkStatus } from '../../openings/application/opening-mark.js';
import {
  canBeDoneFromBolivia,
  countriesOf,
  mainCountryOf,
  regionOf,
} from '../../openings/application/job-reach.js';
import { findMainCities } from '../../openings/application/place-names.js';
import type { ListedOpening } from '../../openings/application/ports/opening-reader.port.js';
import type { SameJobLink } from '../../openings/application/same-job.js';
import type { ExplainedAnalysis } from '../application/use-cases/get-analysis.use-case.js';
import type { ListedAnalysis } from '../application/use-cases/list-analyses.use-case.js';
import type {
  JobLevel,
  JobRequirement,
  JobRole,
  Workplace,
} from '../domain/job-reading.js';
import type { Brake, MatchLevel } from '../domain/match-score.js';
import type { ScoreGroup } from '../domain/score-groups.js';

/** What tells one opening from another. `GET /openings/:id` has the rest. */
export interface OpeningSummary {
  id: number;
  title: string;
  company: string;
  location: string;
  /** As in `GET /openings`, and the three below. */
  country: string;
  /** Every country where it is or can be done, with that one. */
  countries: string[];
  /** `latam` when it is remote for several countries of the region. */
  region: 'latam' | null;
  /** Whether the source says as data that it can be done from Bolivia. */
  acceptsBolivia: 'yes' | 'no' | 'unknown';
  remote: boolean;
  /** The original posting. */
  url: string;
  /** Null when the source does not say it. */
  postedAt: string | null;
  /** When job-radar found it. */
  firstSeenAt: string;
  closesAt: string | null;
  topic: string;
  acceptedPlace: boolean;
  /** As in `GET /openings`: Montero is Santa Cruz. */
  acceptedCities: string[];
  status: 'open' | 'closed';
}

/** What the candidate thinks of a job, as in `GET /openings`. */
export interface JobMark {
  status: MarkStatus;
  /** Why it was discarded, or null. */
  reason: string | null;
  /** Null while it is new. */
  changedAt: string | null;
}

/** Another posting of the same job, as in `GET /openings`. */
export interface SameJobPosting extends Omit<SameJobLink, 'postedAt'> {
  /** Null when its source does not say it. */
  postedAt: string | null;
}

/** An analysis in the list. Times are ISO 8601, in UTC. */
export interface AnalysisItem {
  score: number;
  /** From 0 to 100, without the limit of the brakes. */
  scoreBeforeBrakes: number;
  /** The ones that lowered the score, the lowest limit first. */
  brakes: Brake[];
  level: MatchLevel;
  reason: string;
  /** How and from where it can be done. Null until the AI is asked for it. */
  workplace: Workplace | null;
  model: string;
  analyzedAt: string;
  /** Null when there is no profile to compare with. */
  isProfileOutdated: boolean | null;
  /** Whether the posting changed after it was analyzed. */
  isContentOutdated: boolean;
  opening: OpeningSummary;
  mark: JobMark;
  /** The other postings of the same job. Empty without any. */
  sameJob: SameJobPosting[];
}

export interface AnalysisDetail extends AnalysisItem {
  role: JobRole;
  /** The one of the job. `level` is the one of the score. */
  jobLevel: JobLevel;
  yearsRequired: number | null;
  isPaid: boolean | null;
  groups: ScoreGroup[];
  requirements: JobRequirement[];
  warnings: string[];
  cvHighlights: string[];
  bestCase: string | null;
  bestCaseUrl: string | null;
}

export interface AnalysesPage {
  items: AnalysisItem[];
  total: number;
  limit: number;
  offset: number;
}

export function toItem({
  analysis,
  match,
  opening,
  mark,
  sameJob,
  isProfileOutdated,
  isContentOutdated,
}: ListedAnalysis): AnalysisItem {
  return {
    score: match.score,
    scoreBeforeBrakes: match.scoreBeforeBrakes,
    brakes: match.brakes,
    level: match.level,
    reason: analysis.reading.reason,
    workplace: analysis.reading.workplace,
    model: analysis.model,
    analyzedAt: analysis.analyzedAt.toISOString(),
    isProfileOutdated,
    isContentOutdated,
    opening: toSummary(opening),
    mark: { ...mark, changedAt: mark.changedAt?.toISOString() ?? null },
    sameJob: sameJob.map((twin) => ({
      ...twin,
      postedAt: twin.postedAt?.toISOString() ?? null,
    })),
  };
}

export function toDetail(explained: ExplainedAnalysis): AnalysisDetail {
  const { match, bestCaseUrl } = explained;
  const { reading } = explained.analysis;
  return {
    ...toItem(explained),
    role: reading.role,
    jobLevel: reading.level,
    yearsRequired: reading.yearsRequired,
    isPaid: reading.isPaid,
    groups: match.groups,
    requirements: reading.requirements,
    warnings: reading.warnings,
    cvHighlights: reading.cvHighlights,
    bestCase: reading.bestCase,
    bestCaseUrl,
  };
}

function toSummary(opening: ListedOpening): OpeningSummary {
  return {
    id: opening.id,
    title: opening.title,
    company: opening.company,
    location: opening.location,
    country: mainCountryOf(opening),
    countries: countriesOf(opening),
    region: regionOf(opening),
    acceptsBolivia: canBeDoneFromBolivia(opening.acceptedFrom),
    remote: opening.remote,
    url: opening.url,
    postedAt: opening.postedAt?.toISOString() ?? null,
    firstSeenAt: opening.firstSeenAt.toISOString(),
    closesAt: opening.closesAt?.toISOString() ?? null,
    topic: opening.topic,
    acceptedPlace: opening.acceptedPlace,
    acceptedCities: findMainCities(opening),
    status: opening.closedAt === null ? 'open' : 'closed',
  };
}
