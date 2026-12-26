import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  viewChildren,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Openings } from '../data/openings';
import { groupOpenings, headline } from '../domain/groups';
import type { ListedOpening } from '../domain/opening';
import { isInPlace, PLACES, readPlace } from '../domain/place';
import {
  readStatusFilter,
  STATUS_FILTERS,
  type StatusFilter,
} from '../domain/status-filter';
import { LoadError } from '../load-error';
import { OpeningRow } from './opening-row';
import { ScoreScale } from './score-scale';

/** What the page shows, and when it was read. */
interface Reading {
  filter: StatusFilter;
  openings: ListedOpening[];
  now: Date;
}

@Component({
  selector: 'app-opening-list',
  imports: [LoadError, OpeningRow, ScoreScale],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './opening-list.html',
  styleUrl: './opening-list.css',
})
export class OpeningList {
  /** From the URL, as the user or a link wrote them. */
  readonly lugar = input<string>();
  readonly estado = input<string>();

  protected readonly places = PLACES;
  protected readonly statusFilters = STATUS_FILTERS;
  protected readonly activeId = signal<number | null>(null);

  private readonly router = inject(Router);
  private readonly source = inject(Openings);
  private readonly rowViews = viewChildren(OpeningRow);

  protected readonly place = computed(() => readPlace(this.lugar()));
  protected readonly statusFilter = computed(() =>
    readStatusFilter(this.estado()),
  );
  protected readonly isFiltered = computed(
    () => this.place() !== null || this.statusFilter() !== STATUS_FILTERS[0],
  );

  protected readonly openings = rxResource({
    params: () => this.statusFilter().status,
    stream: ({ params: status }) => this.source.list(status),
  });

  /** The previous list stays while another one is on its way. */
  private readonly lastReading = linkedSignal<
    { filter: StatusFilter; openings: ListedOpening[] | undefined },
    Reading | null
  >({
    source: () => {
      const filter = this.statusFilter();
      const openings = this.openings.hasValue()
        ? this.openings.value()
        : this.source.lastList(filter.status);
      return { filter, openings };
    },
    computation: ({ filter, openings }, previous) =>
      openings
        ? { filter, openings, now: new Date() }
        : (previous?.value ?? null),
  });

  protected readonly hasFailed = computed(
    () => this.openings.status() === 'error',
  );
  /** After a failure, only a list of the chosen status is true. */
  protected readonly reading = computed(() => {
    const reading = this.lastReading();
    const isOther = reading?.filter !== this.statusFilter();
    return this.hasFailed() && isOther ? null : reading;
  });

  private readonly visible = computed(
    () =>
      this.reading()?.openings.filter(({ opening }) =>
        isInPlace(opening, this.place()),
      ) ?? [],
  );
  protected readonly groups = computed(() => groupOpenings(this.visible()));
  protected readonly headline = computed(() => {
    const reading = this.reading();
    return reading && headline(this.visible(), reading.now);
  });
  protected readonly rows = computed(() =>
    this.rowViews().map((row) => {
      const { opening, match } = row.item();
      return {
        id: opening.id,
        score: match?.score ?? null,
        element: row.element,
      };
    }),
  );

  protected filterBy(name: 'lugar' | 'estado', event: Event): void {
    const { value } = event.target as HTMLSelectElement;
    // The default ones stay out of the URL.
    void this.router.navigate([], {
      queryParams: { [name]: value || null },
      queryParamsHandling: 'merge',
    });
  }

  protected removeFilters(): void {
    void this.router.navigate([], {
      queryParams: { lugar: null, estado: null },
      queryParamsHandling: 'merge',
    });
  }
}
