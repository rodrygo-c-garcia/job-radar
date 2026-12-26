import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Put,
  Query,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { findSameJob } from '../application/same-job.js';
import { FindJobsUseCase } from '../application/use-cases/find-jobs.use-case.js';
import { FindMarksUseCase } from '../application/use-cases/find-marks.use-case.js';
import { FindSameJobUseCase } from '../application/use-cases/find-same-job.use-case.js';
import { GetOpeningUseCase } from '../application/use-cases/get-opening.use-case.js';
import { ListOpeningsUseCase } from '../application/use-cases/list-openings.use-case.js';
import { MarkOpeningUseCase } from '../application/use-cases/mark-opening.use-case.js';
import { markOf } from '../domain/opening-mark.js';
import { type MarkRequest, markRequestSchema } from './mark-request.js';
import {
  type MarkResponse,
  type OpeningDetail,
  type OpeningsPage,
  toDetail,
  toItem,
  toMark,
} from './opening-response.js';
import {
  type OpeningParams,
  openingParamsSchema,
  type OpeningsQuery,
  openingsQuerySchema,
} from './openings-query.js';

/** Answers 400 with the name of each parameter or field that breaks the schema. */
const validation = new StandardSchemaValidationPipe();

/** Only the mark can change: the rest is what the sources publish. */
@Controller('openings')
export class OpeningsController {
  constructor(
    private readonly listOpenings: ListOpeningsUseCase,
    private readonly getOpening: GetOpeningUseCase,
    private readonly findJobs: FindJobsUseCase,
    private readonly findSameJobOf: FindSameJobUseCase,
    private readonly findMarks: FindMarksUseCase,
    private readonly markOpening: MarkOpeningUseCase,
  ) {}

  @Get()
  async list(
    @Query({ schema: openingsQuerySchema, pipes: [validation] })
    { topic, mark, city, status, from, to, limit, offset }: OpeningsQuery,
  ): Promise<OpeningsPage> {
    const jobs = await this.findJobs.execute(status);
    const marks = await this.findMarks.execute(
      jobs.map((job) => job.map(({ id }) => id)),
    );
    // The mark is of the job, so the search gets the postings that have it.
    const ids =
      mark &&
      [...marks]
        .filter(([, { status: one }]) => mark.includes(one))
        .map(([id]) => id);
    const { items, total } = await this.listOpenings.execute(
      { ids, topics: topic, city, status, from, to },
      { limit, offset },
    );
    return {
      items: items.map((one) =>
        toItem(
          one,
          // One stored just now is not there yet.
          marks.get(one.id) ?? markOf(undefined),
          findSameJob(jobs, one.id),
        ),
      ),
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
    if (!opening) throw noOpening(id);
    const sameJob = await this.findSameJobOf.execute(opening);
    const marks = await this.findMarks.execute([
      [id, ...sameJob.map(({ openingId }) => openingId)],
    ]);
    return toDetail(opening, marks.get(id) ?? markOf(undefined), sameJob);
  }

  @Put(':id/mark')
  async mark(
    @Param({ schema: openingParamsSchema, pipes: [validation] })
    { id }: OpeningParams,
    @Body({ schema: markRequestSchema, pipes: [validation] })
    change: MarkRequest,
  ): Promise<MarkResponse> {
    const mark = await this.markOpening.execute(id, change);
    if (!mark) throw noOpening(id);
    return toMark(mark);
  }
}

function noOpening(id: number): NotFoundException {
  return new NotFoundException(`No opening has the id ${id}`);
}
