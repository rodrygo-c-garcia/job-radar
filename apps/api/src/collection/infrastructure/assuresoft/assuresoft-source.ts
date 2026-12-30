import type {
  CollectedOpening,
  JobSource,
} from '../../application/ports/job-source.port.js';
import { JobBoard } from '../job-board.js';
import { type PagedSourceDependencies, untilStopped } from '../job-pages.js';
import type { SiteClientOptions } from '../site-client.js';
import { ASSURESOFT_SITE, readOpenPositions } from './assuresoft-list.js';
import { readAssureSoftPage } from './assuresoft-page.js';

/** Reads the open positions of assuresoft.com. */
export class AssureSoftSource implements JobSource {
  readonly id = 'assuresoft';
  readonly name = 'assuresoft.com';
  readonly url = `${ASSURESOFT_SITE}/careers/open-positions`;
  readonly country = 'BO';
  private readonly board: JobBoard;

  constructor(
    dependencies: PagedSourceDependencies,
    options: SiteClientOptions = {},
  ) {
    this.board = new JobBoard(
      {
        sourceId: this.id,
        company: 'AssureSoft',
        listUrl: this.url,
        readList: readOpenPositions,
        readPage: readAssureSoftPage,
      },
      dependencies,
      options,
    );
  }

  fetchOpenings(signal?: AbortSignal): Promise<CollectedOpening[]> {
    return untilStopped(this.id, () => this.board.read(signal), signal);
  }
}
