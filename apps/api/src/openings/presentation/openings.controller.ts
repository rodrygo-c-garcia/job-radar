import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { findSameJob } from '../application/same-job.js';
import { FindJobsUseCase } from '../application/use-cases/find-jobs.use-case.js';
import { FindSameJobUseCase } from '../application/use-cases/find-same-job.use-case.js';
import { GetOpeningUseCase } from '../application/use-cases/get-opening.use-case.js';
import { ListOpeningsUseCase } from '../application/use-cases/list-openings.use-case.js';
import {
  type OpeningDetail,
  type OpeningsPage,
  toDetail,
  toItem,
} from './opening-response.js';
import {
  type OpeningParams,
  openingParamsSchema,
  type OpeningsQuery,
  openingsQuerySchema,
} from './openings-query.js';

/** Answers 400 with the name of each parameter that breaks the schema. */
const validation = new StandardSchemaValidationPipe();

/** Read only: the openings change only when a source is collected. */
@Controller('openings')
export class OpeningsController {
  constructor(
    private readonly listOpenings: ListOpeningsUseCase,
    private readonly getOpening: GetOpeningUseCase,
    private readonly findJobs: FindJobsUseCase,
    private readonly findSameJobOf: FindSameJobUseCase,
  ) {}

  @Get()
  async list(
    @Query({ schema: openingsQuerySchema, pipes: [validation] })
    { topic, city, status, from, to, limit, offset }: OpeningsQuery,
  ): Promise<OpeningsPage> {
    const [{ items, total }, jobs] = await Promise.all([
      this.listOpenings.execute(
        { topics: topic, city, status, from, to },
        { limit, offset },
      ),
      this.findJobs.execute(status),
    ]);
    return {
      items: items.map((one) => toItem(one, findSameJob(jobs, one.id))),
      total,
      limit,
      offset,
    };
  }

  @Get(':id')
  async get(
    @Param({ schema: openingParamsSchema, pipes: [validation] })
    { id }: OpeningParams,
  ): Promise<OpeningDetail> {
    const opening = await this.getOpening.execute(id);
    if (!opening) throw new NotFoundException(`No opening has the id ${id}`);
    return toDetail(opening, await this.findSameJobOf.execute(opening));
  }
}
