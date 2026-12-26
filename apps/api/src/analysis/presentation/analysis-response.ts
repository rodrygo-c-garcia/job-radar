import type { StoredOpening } from '../../openings/application/ports/opening-reader.port.js';
import type { ExplainedAnalysis } from '../application/use-cases/get-analysis.use-case.js';
import type { ListedAnalysis } from '../application/use-cases/list-analyses.use-case.js';
import type {
  JobLevel,
  JobRequirement,
  JobRole,
} from '../domain/job-reading.js';
import type { Brake, MatchLevel } from '../domain/match-score.js';
import type { ScoreGroup } from '../domain/score-groups.js';

/** What tells one opening from another. `GET /openings/:id` has the rest. */
export interface OpeningSummary {
  id: number;
  title: string;
  company: string;
  location: string;
  remote: boolean;
  /** The original posting. */
  url: string;
  postedAt: string;
  closesAt: string | null;
  topic: string;
  acceptedPlace: boolean;
  status: 'open' | 'closed';
}

/** An analysis in the list. Times are ISO 8601, in UTC. */
export interface AnalysisItem {
  score: number;
  level: MatchLevel;
  reason: string;
  model: string;
  analyzedAt: string;
  /** Null when there is no profile to compare with. */
  isProfileOutdated: boolean | null;
  /** Whether the posting changed after it was analyzed. */
  isContentOutdated: boolean;
  opening: OpeningSummary;
}

export interface AnalysisDetail extends AnalysisItem {
  role: JobRole;
  /** The one of the job. `level` is the one of the score. */
  jobLevel: JobLevel;
  yearsRequired: number | null;
  isPaid: boolean | null;
  groups: ScoreGroup[];
  brakes: Brake[];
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
  opening,
  isProfileOutdated,
  isContentOutdated,
}: ListedAnalysis): AnalysisItem {
  return {
    score: analysis.score,
    level: analysis.level,
    reason: analysis.reading.reason,
    model: analysis.model,
    analyzedAt: analysis.analyzedAt.toISOString(),
    isProfileOutdated,
    isContentOutdated,
    opening: toSummary(opening),
  };
}

export function toDetail(explained: ExplainedAnalysis): AnalysisDetail {
  const { match, bestCaseUrl } = explained;
  const { reading } = explained.analysis;
  return {
    ...toItem(explained),
    // The stored score can still be of the rules before a change.
    score: match.score,
    level: match.level,
    role: reading.role,
    jobLevel: reading.level,
    yearsRequired: reading.yearsRequired,
    isPaid: reading.isPaid,
    groups: match.groups,
    brakes: match.brakes,
    requirements: reading.requirements,
    warnings: reading.warnings,
    cvHighlights: reading.cvHighlights,
    bestCase: reading.bestCase,
    bestCaseUrl,
  };
}

function toSummary(opening: StoredOpening): OpeningSummary {
  return {
    id: opening.id,
    title: opening.title,
    company: opening.company,
    location: opening.location,
    remote: opening.remote,
    url: opening.url,
    postedAt: opening.postedAt.toISOString(),
    closesAt: opening.closesAt?.toISOString() ?? null,
    topic: opening.topic,
    acceptedPlace: opening.acceptedPlace,
    status: opening.closedAt === null ? 'open' : 'closed',
  };
}
