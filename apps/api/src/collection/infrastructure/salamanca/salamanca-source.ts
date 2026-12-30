import type {
  CollectedOpening,
  JobSource,
} from '../../application/ports/job-source.port.js';
import { JobBoard } from '../job-board.js';
import { type PagedSourceDependencies, untilStopped } from '../job-pages.js';
import type { SiteClientOptions } from '../site-client.js';
import { SALAMANCA_JOBS, readSalamancaJobs } from './salamanca-list.js';

/** Reads salamancasolutions.com, which has all its jobs in one page. */
export class SalamancaSource implements JobSource {
  readonly id = 'salamanca';
  readonly name = 'salamancasolutions.com';
  readonly url = SALAMANCA_JOBS;
  readonly country = 'BO';
  private readonly board: JobBoard;

  constructor(
    dependencies: PagedSourceDependencies,
    options: SiteClientOptions = {},
  ) {
    this.board = new JobBoard(
      {
        sourceId: this.id,
        company: 'Salamanca Solutions',
        listUrl: this.url,
        readList: readSalamancaJobs,
      },
      dependencies,
      options,
    );
  }

  fetchOpenings(signal?: AbortSignal): Promise<CollectedOpening[]> {
    return untilStopped(this.id, () => this.board.read(signal), signal);
  }
}
