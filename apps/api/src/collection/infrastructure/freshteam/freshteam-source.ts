import type {
  CollectedOpening,
  JobSource,
} from '../../application/ports/job-source.port.js';
import { JobBoard } from '../job-board.js';
import { type PagedSourceDependencies, untilStopped } from '../job-pages.js';
import type { SiteClientOptions } from '../site-client.js';
import type { FreshteamCompany } from './freshteam-companies.js';
import { readFreshteamJobs } from './freshteam-list.js';
import { readFreshteamPage } from './freshteam-page.js';

/** Reads the openings of one company from its freshteam.com site. */
export class FreshteamSource implements JobSource {
  readonly id: string;
  readonly name: string;
  readonly url: string;
  readonly country: string;
  private readonly board: JobBoard;

  constructor(
    { account, name, country }: FreshteamCompany,
    dependencies: PagedSourceDependencies,
    options: SiteClientOptions = {},
  ) {
    this.id = `freshteam:${account}`;
    this.name = `${account}.freshteam.com`;
    this.country = country;
    const origin = `https://${this.name}`;
    this.url = `${origin}/jobs`;
    this.board = new JobBoard(
      {
        sourceId: this.id,
        company: name,
        listUrl: this.url,
        readList: (html) => readFreshteamJobs(html, { origin, country }),
        readPage: readFreshteamPage,
      },
      dependencies,
      options,
    );
  }

  fetchOpenings(signal?: AbortSignal): Promise<CollectedOpening[]> {
    return untilStopped(this.id, () => this.board.read(signal), signal);
  }
}
