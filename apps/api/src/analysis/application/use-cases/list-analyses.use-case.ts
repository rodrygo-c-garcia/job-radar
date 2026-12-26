import type { StoredOpening } from '../../../openings/application/ports/opening-reader.port.js';
import type { FindOpeningIdsUseCase } from '../../../openings/application/use-cases/find-opening-ids.use-case.js';
import type { FindOpeningsByIdUseCase } from '../../../openings/application/use-cases/find-openings-by-id.use-case.js';
import type { Analysis } from '../../domain/analysis.js';
import type { MatchLevel } from '../../domain/match-score.js';
import {
  findUsableProfile,
  freshnessOf,
  type AnalysisFreshness,
} from '../analysis-freshness.js';
import type { AnalysisRepository } from '../ports/analysis-repository.port.js';
import type { GetCandidateProfileUseCase } from './get-candidate-profile.use-case.js';

export interface ListedAnalysis extends AnalysisFreshness {
  analysis: Analysis;
  opening: StoredOpening;
}

export interface ListedAnalyses {
  items: ListedAnalysis[];
  total: number;
}

/**
 * A page of the current analyses, best score first. The openings belong to
 * another module, so their ids arrive first as a filter, and PostgreSQL still
 * sorts and pages. Then only the openings of the page are read.
 */
export class ListAnalysesUseCase {
  constructor(
    private readonly analyses: Pick<AnalysisRepository, 'listCurrent'>,
    private readonly findOpeningIds: Pick<FindOpeningIdsUseCase, 'execute'>,
    private readonly findOpenings: Pick<FindOpeningsByIdUseCase, 'execute'>,
    private readonly getProfile: Pick<GetCandidateProfileUseCase, 'execute'>,
  ) {}

  async execute(
    filters: {
      /** Of the opening. */
      status: 'open' | 'closed' | 'all';
      levels?: readonly MatchLevel[];
    },
    page: { limit: number; offset: number },
  ): Promise<ListedAnalyses> {
    const openingIds = await this.findOpeningIds.execute(filters.status);
    const { items, total } = await this.analyses.listCurrent(
      { openingIds, levels: filters.levels },
      page,
    );
    const [openings, profile] = await Promise.all([
      this.findOpenings.execute(items.map(({ openingId }) => openingId)),
      findUsableProfile(this.getProfile),
    ]);
    const byId = new Map(openings.map((opening) => [opening.id, opening]));
    return {
      items: items.flatMap((analysis) => {
        const opening = byId.get(analysis.openingId);
        if (!opening) return [];
        return {
          analysis,
          opening,
          ...freshnessOf(analysis, opening, profile),
        };
      }),
      total,
    };
  }
}
