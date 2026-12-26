import type { ServerResponse } from 'node:http';
import {
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Put,
  Res,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { ListSourcesUseCase } from '../application/use-cases/list-sources.use-case.js';
import { ReadSourceNowUseCase } from '../application/use-cases/read-source-now.use-case.js';
import { SwitchSourceUseCase } from '../application/use-cases/switch-source.use-case.js';
import { type SourceRequest, sourceRequestSchema } from './source-request.js';
import { type SourceResponse, toSource } from './source-response.js';

/** Answers 400 with the name of each field that breaks the schema. */
const validation = new StandardSchemaValidationPipe();

@Controller('sources')
export class SourcesController {
  constructor(
    private readonly listSources: ListSourcesUseCase,
    private readonly switchSource: SwitchSourceUseCase,
    private readonly readSourceNow: ReadSourceNowUseCase,
  ) {}

  @Get()
  async list(): Promise<SourceResponse[]> {
    return (await this.listSources.execute()).map(toSource);
  }

  @Put(':id')
  async switch(
    @Param('id') id: string,
    @Body({ schema: sourceRequestSchema, pipes: [validation] })
    { enabled }: SourceRequest,
  ): Promise<SourceResponse> {
    if (!(await this.switchSource.execute(id, enabled))) throw noSource(id);
    return this.get(id);
  }

  /** Answers when the read starts. `GET /sources` tells how it goes. */
  @Post(':id/runs')
  @HttpCode(HttpStatus.ACCEPTED)
  async read(
    @Param('id') id: string,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<SourceResponse> {
    const result = await this.readSourceNow.execute(id);
    switch (result.status) {
      case 'started':
        return this.get(id);
      case 'unknown':
        throw noSource(id);
      case 'collection-off':
        throw new ConflictException('The collection is turned off');
      case 'running':
        throw new ConflictException('Another collection is running');
      case 'disabled':
        throw new ConflictException(`The source ${id} is turned off`);
      case 'too-soon': {
        const seconds = Math.ceil(result.retryAfterMs / 1000);
        response.setHeader('Retry-After', seconds);
        throw tooSoon(id, seconds);
      }
    }
  }

  private async get(id: string): Promise<SourceResponse> {
    const source = (await this.listSources.execute()).find(
      (one) => one.id === id,
    );
    if (!source) throw noSource(id);
    return toSource(source);
  }
}

function noSource(id: string): NotFoundException {
  return new NotFoundException(`No source has the id ${id}`);
}

/** Nest has no exception for this one. */
function tooSoon(id: string, seconds: number): HttpException {
  return new HttpException(
    {
      statusCode: HttpStatus.TOO_MANY_REQUESTS,
      error: 'Too Many Requests',
      message: `The source ${id} was read less than 15 minutes ago. Try again in ${seconds} seconds`,
    },
    HttpStatus.TOO_MANY_REQUESTS,
  );
}
