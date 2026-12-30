import type {
  CollectedOpening,
  JobSource,
} from '../../application/ports/job-source.port.js';
import { JobBoard } from '../job-board.js';
import { type PagedSourceDependencies, untilStopped } from '../job-pages.js';
import type { SiteClientOptions } from '../site-client.js';
import { CONTABLY_CAREERS, readCareers } from './contably-list.js';
import { readContablyPage } from './contably-page.js';

/** Reads the careers page of contably.co, and the page of each job. */
export class ContablySource implements JobSource {
  readonly id = 'contably';
  readonly name = 'contably.co';
  readonly url = CONTABLY_CAREERS;
  readonly country = 'BO';
  private readonly board: JobBoard;

  constructor(
    dependencies: PagedSourceDependencies,
    options: SiteClientOptions = {},
  ) {
    this.board = new JobBoard(
      {
        sourceId: this.id,
        company: 'Contably',
        listUrl: this.url,
        readList: readCareers,
        readPage: readContablyPage,
      },
      dependencies,
      options,
    );
  }

  fetchOpenings(signal?: AbortSignal): Promise<CollectedOpening[]> {
    return untilStopped(this.id, () => this.board.read(signal), signal);
  }
}
