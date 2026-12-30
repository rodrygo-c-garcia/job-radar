import type {
  CollectedOpening,
  JobSource,
} from '../../application/ports/job-source.port.js';
import { JobBoard } from '../job-board.js';
import { type PagedSourceDependencies, untilStopped } from '../job-pages.js';
import type { SiteClientOptions } from '../site-client.js';
import { INDATTA_JOBS, readIndattaJobs } from './indatta-list.js';
import { readIndattaPage } from './indatta-page.js';

/** Reads the page of jobs of indatta.com, and the one of each job. */
export class IndattaSource implements JobSource {
  readonly id = 'indatta';
  readonly name = 'indatta.com';
  readonly url = INDATTA_JOBS;
  readonly country = 'BO';
  private readonly board: JobBoard;

  constructor(
    dependencies: PagedSourceDependencies,
    options: SiteClientOptions = {},
  ) {
    this.board = new JobBoard(
      {
        sourceId: this.id,
        company: 'Indatta',
        listUrl: this.url,
        readList: readIndattaJobs,
        readPage: readIndattaPage,
        isListOld: true,
      },
      dependencies,
      options,
    );
  }

  fetchOpenings(signal?: AbortSignal): Promise<CollectedOpening[]> {
    return untilStopped(this.id, () => this.board.read(signal), signal);
  }
}
