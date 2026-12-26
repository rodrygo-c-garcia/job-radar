import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { GetAnalysisUseCase } from '../application/use-cases/get-analysis.use-case.js';
import { ListAnalysesUseCase } from '../application/use-cases/list-analyses.use-case.js';
import {
  type AnalysesQuery,
  analysesQuerySchema,
  type AnalysisParams,
  analysisParamsSchema,
} from './analyses-query.js';
import {
  type AnalysesPage,
  type AnalysisDetail,
  toDetail,
  toItem,
} from './analysis-response.js';

/** Answers 400 with the name of each parameter that breaks the schema. */
const validation = new StandardSchemaValidationPipe();

/** Read only. An analysis is known by its opening, which has one current. */
@Controller('analyses')
export class AnalysesController {
  constructor(
    private readonly listAnalyses: ListAnalysesUseCase,
    private readonly getAnalysis: GetAnalysisUseCase,
  ) {}

  @Get()
  async list(
    @Query({ schema: analysesQuerySchema, pipes: [validation] })
    { level, mark, status, limit, offset }: AnalysesQuery,
  ): Promise<AnalysesPage> {
    const { items, total } = await this.listAnalyses.execute(
      { status, levels: level, marks: mark },
      { limit, offset },
    );
    return { items: items.map(toItem), total, limit, offset };
  }

  @Get(':openingId')
  async get(
    @Param({ schema: analysisParamsSchema, pipes: [validation] })
    { openingId }: AnalysisParams,
  ): Promise<AnalysisDetail> {
    const analysis = await this.getAnalysis.execute(openingId);
    if (!analysis) {
      throw new NotFoundException(
        `No analysis has the opening id ${openingId}`,
      );
    }
    return toDetail(analysis);
  }
}
