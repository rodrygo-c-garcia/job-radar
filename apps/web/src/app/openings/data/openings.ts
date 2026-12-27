import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import {
  catchError,
  defer,
  EMPTY,
  expand,
  forkJoin,
  map,
  type Observable,
  of,
  reduce,
  switchMap,
  tap,
  throwError,
} from 'rxjs';
import { keptReading } from '../../core/kept-reading';
import type { Explanation } from '../domain/explanation';
import { joinJobs } from '../domain/join-jobs';
import type { PublishedJobs } from '../domain/jobs-by-source';
import type { Job, ListedOpening, Match, Opening } from '../domain/opening';
import { Marks } from './marks';

interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

/** What both lists and both details say of a job, next to the rest. */
type JobMarks = Pick<Job, 'mark' | 'sameJob'>;
type AnalysisItem = Match & JobMarks & { opening: Opening };
type AnalysisDetail = Explanation & JobMarks & { opening: Opening };
type OpeningItem = ListedOpening & JobMarks;
type OpeningDetail = OpeningItem & { description: string };

/** `explanation` is null until the AI reads the opening. */
export type OpeningReport =
  | { job: Job; explanation: Explanation }
  | { job: Job; explanation: null; description: string };

/** The most that the API gives at once. */
const PAGE_SIZE = 100;

/** The jobs of the API. `Marks` has what changed since they were read. */
@Service()
export class Openings {
  private readonly http = inject(HttpClient);
  private readonly marks = inject(Marks);

  /** Every job that is worth showing, open and closed. */
  readonly list = keptReading(() => this.readList());

  /** Only the open ones, which is all that the cover needs. */
  readonly open = keptReading(() => this.readOpen());

  /** Every open posting of software, and which ones fit him. */
  readonly published = keptReading<PublishedJobs>(() =>
    forkJoin({
      openings: this.readOpenSoftware(),
      fitting: this.readAnalyzed('status=open&level=apply,try'),
    }),
  );

  /** Null when no opening has that id. */
  read(id: number): Observable<OpeningReport | null> {
    return defer(() => {
      const reading = this.marks.startReading();
      return this.readAnalysis(id).pipe(
        switchMap((report) => (report ? of(report) : this.readOpening(id))),
        tap((report) => report && this.marks.learn(report.job, reading)),
      );
    });
  }

  /** What the list already said about an opening. */
  lastSeen(id: number): Job | null {
    const jobs = this.list.last()?.value ?? [];
    return jobs.find(({ opening }) => opening.id === id) ?? null;
  }

  private readList(): Observable<Job[]> {
    const reading = this.marks.startReading();
    return forkJoin([
      this.readAnalyzed('status=all'),
      this.readWaiting(),
      // The user can decide before the AI reads one, and must still find it.
      this.readAll<OpeningItem>(
        '/api/openings?status=closed&mark=interested,applied,discarded',
      ),
    ]).pipe(
      map(([analyzed, waiting, decided]) =>
        joinJobs(analyzed, [
          ...waiting,
          ...decided.map((opening) => toJob(opening, null, opening)),
        ]),
      ),
      tap(() => this.marks.forget(reading)),
    );
  }

  private readOpen(): Observable<Job[]> {
    return forkJoin([
      this.readAnalyzed('status=open'),
      this.readWaiting(),
    ]).pipe(map(([analyzed, waiting]) => joinJobs(analyzed, waiting)));
  }

  private readAnalyzed(filters: string): Observable<Job[]> {
    return this.readAll<AnalysisItem>(`/api/analyses?${filters}`).pipe(
      map((analyses) =>
        analyses.map((analysis) => toJob(analysis.opening, analysis, analysis)),
      ),
    );
  }

  /** The ones that the AI has not read, and some that it has. */
  private readWaiting(): Observable<Job[]> {
    return this.readOpenSoftware().pipe(
      map((openings) =>
        openings.map((opening) => toJob(opening, null, opening)),
      ),
    );
  }

  /** Without an accepted place, the AI never reads them. */
  private readOpenSoftware(): Observable<OpeningItem[]> {
    return this.readAll<OpeningItem>(
      '/api/openings?status=open&topic=development,data',
    ).pipe(
      map((openings) => openings.filter(({ acceptedPlace }) => acceptedPlace)),
    );
  }

  private readAnalysis(id: number): Observable<OpeningReport | null> {
    return this.readOrNull<AnalysisDetail>(`/api/analyses/${id}`).pipe(
      map(
        (analysis) =>
          analysis && {
            job: toJob(analysis.opening, analysis, analysis),
            explanation: analysis,
          },
      ),
    );
  }

  private readOpening(id: number): Observable<OpeningReport | null> {
    return this.readOrNull<OpeningDetail>(`/api/openings/${id}`).pipe(
      map(
        (opening) =>
          opening && {
            job: toJob(opening, null, opening),
            explanation: null,
            description: opening.description,
          },
      ),
    );
  }

  /** `total` can count items that no page has, so the offset decides. */
  private readAll<T>(url: string): Observable<T[]> {
    const readPage = (offset: number) =>
      this.http.get<Page<T>>(`${url}&limit=${PAGE_SIZE}&offset=${offset}`);
    return readPage(0).pipe(
      expand(({ offset, limit, total }) =>
        offset + limit < total ? readPage(offset + limit) : EMPTY,
      ),
      reduce<Page<T>, T[]>((items, page) => [...items, ...page.items], []),
    );
  }

  private readOrNull<T>(url: string): Observable<T | null> {
    return this.http
      .get<T>(url)
      .pipe(
        catchError((error: unknown) =>
          error instanceof HttpErrorResponse && error.status === 404
            ? of(null)
            : throwError(() => error),
        ),
      );
  }
}

function toJob(
  opening: Opening,
  match: Match | null,
  { mark, sameJob }: JobMarks,
): Job {
  return { opening, match, mark, sameJob };
}
