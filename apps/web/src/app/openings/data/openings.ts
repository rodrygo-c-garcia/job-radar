import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import {
  catchError,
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
import type { Explanation } from '../domain/explanation';
import type { ListedOpening, Match, Opening } from '../domain/opening';
import type { StatusFilter } from '../domain/status-filter';

type Status = StatusFilter['status'];

interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

type AnalysisItem = Match & { opening: Opening };
type AnalysisDetail = Explanation & { opening: Opening };
type OpeningDetail = Opening & { description: string };

/** `explanation` is null until the AI reads the opening. */
export type OpeningReport =
  | { opening: Opening; explanation: Explanation }
  | { opening: Opening; explanation: null; description: string };

/** The most that the API gives at once. */
const PAGE_SIZE = 100;

/**
 * The openings of the API. It keeps the last lists, so that going back to one
 * shows it at once while it is read again.
 */
@Service()
export class Openings {
  private readonly http = inject(HttpClient);
  private readonly lists = new Map<Status, ListedOpening[]>();

  list(status: Status): Observable<ListedOpening[]> {
    return forkJoin([
      this.readAll<AnalysisItem>(`/api/analyses?status=${status}`),
      this.readPending(status),
    ]).pipe(
      map(([analyses, candidates]) => {
        const read = new Set(analyses.map(({ opening }) => opening.id));
        return [
          ...analyses.map((match) => ({ opening: match.opening, match })),
          ...candidates
            .filter(({ id }) => !read.has(id))
            .map((opening) => ({ opening, match: null })),
        ];
      }),
      tap((openings) => this.lists.set(status, openings)),
    );
  }

  /** Null when no opening has that id. */
  read(id: number): Observable<OpeningReport | null> {
    return this.readOrNull<AnalysisDetail>(`/api/analyses/${id}`).pipe(
      switchMap((analysis) =>
        analysis
          ? of({ opening: analysis.opening, explanation: analysis })
          : this.readWithoutAnalysis(id),
      ),
    );
  }

  /** The last list read with that status. */
  lastList(status: Status): ListedOpening[] | undefined {
    return this.lists.get(status);
  }

  /** What a list already said about an opening. */
  lastSeen(id: number): ListedOpening | undefined {
    for (const list of this.lists.values()) {
      const found = list.find(({ opening }) => opening.id === id);
      if (found) return found;
    }
    return undefined;
  }

  /** The ones that the AI reads: only open, of its topics and places. */
  private readPending(status: Status): Observable<Opening[]> {
    if (status === 'closed') return of([]);
    return this.readAll<Opening>(
      '/api/openings?status=open&topic=development,data',
    ).pipe(
      map((openings) => openings.filter(({ acceptedPlace }) => acceptedPlace)),
    );
  }

  private readWithoutAnalysis(id: number): Observable<OpeningReport | null> {
    return this.readOrNull<OpeningDetail>(`/api/openings/${id}`).pipe(
      map(
        (opening) =>
          opening && {
            opening,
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
