import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DOCUMENT,
  effect,
  inject,
  Injector,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { injectNow } from '../core/now';
import { Marks } from '../openings/data/marks';
import { Openings } from '../openings/data/openings';
import {
  countFitting,
  jobsBySource,
  type SourceJobs,
} from '../openings/domain/jobs-by-source';
import { injectFilterAddress } from '../shared/filter-address';
import { FilterBar } from '../shared/filter-bar';
import { Icon } from '../shared/icon';
import { LoadError } from '../shared/load-error';
import { Skeleton } from '../shared/skeleton';
import { Sources } from './data/sources';
import {
  addressOf,
  countryName,
  countryOptions,
  countViews,
  emptySites,
  filterSites,
  isWaitingForJobs,
  readFilters,
  type Site,
  type SourceFilters,
  viewAddress,
} from './domain/source-filters';
import { isCountKnown } from './domain/source-numbers';
import { orderSources } from './domain/source-order';
import { SECTIONS, sectionOf, sectionText } from './domain/source-sections';
import { summaryText } from './domain/source-state';
import { NextRead } from './next-read';
import { SourceCard } from './source-card';
import { SourceCardSkeleton } from './source-card-skeleton';

/** Between two questions to the API while it reads a site. */
const POLL_MS = 2000;
/** Of a site without openings of software in his places. */
const NO_JOBS: SourceJobs = { software: 0, fitting: [] };

type Why = ReturnType<typeof emptySites>;

/** Without the jobs, two of the marks cannot be answered. */
const COUNTING: Why = { title: 'Contando las que encajan con tu CV…', why: '' };
const NOT_COUNTED: Why = {
  title: 'No pudimos contar las que encajan con tu CV',
  why: 'Sin ese número no sabemos qué fuentes van acá.',
};

interface Order {
  ids: string[];
  /** Whether it knows how many jobs of each site fit him. */
  hasNumbers: boolean;
  /** Whether it stays until the user leaves. */
  isHeld: boolean;
}

/** The sites that are shown. */
interface Shown {
  ids: ReadonlySet<string>;
  isHeld: boolean;
}

/** The sites where the openings come from. */
@Component({
  selector: 'app-sources-page',
  imports: [
    FilterBar,
    Icon,
    LoadError,
    NextRead,
    NgTemplateOutlet,
    Skeleton,
    SourceCard,
    SourceCardSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:visibilitychange)': 'followVisibility()' },
  templateUrl: './sources-page.html',
  styleUrl: './sources-page.css',
})
export class SourcesPage {
  /** From the URL, as the user or a link wrote them. */
  readonly q = input<string>();
  readonly pais = input<string>();
  readonly ver = input<string>();

  protected readonly sources = inject(Sources);

  protected readonly published = inject(Openings).published;

  private readonly marks = inject(Marks);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly isVisible = signal(!this.document.hidden);
  /** It says how many minutes are left to read a site again. */
  protected readonly now = injectNow();

  protected readonly filterBy = injectFilterAddress();
  protected readonly filters = computed(() =>
    readFilters(this.q(), this.pais(), this.ver()),
  );

  protected readonly summary = computed(() => {
    const all = this.sources.all();
    if (!all) return null;
    const on = all.filter(({ enabled }) => enabled).length;
    return {
      ...summaryText(all),
      on: `${on} de ${all.length}`,
    };
  });

  /** Null while they are not known. */
  private readonly jobs = computed(() => {
    const value = this.published.last()?.value;
    if (!value) return null;
    const fitting = this.marks.apply(value.fitting);
    return jobsBySource({ ...value, fitting }, this.now());
  });

  /**
   * Once all is read it is held: turning a site off, or a new read of it, never
   * moves its card away from the pointer or the focus of who uses it.
   */
  private readonly order = linkedSignal<
    {
      all: ReturnType<Sources['all']>;
      jobs: Map<string, SourceJobs> | null;
      isSettled: boolean;
    },
    Order
  >({
    source: () => ({
      all: this.sources.all(),
      jobs: this.jobs(),
      isSettled: !this.sources.isLoading() && !this.published.isLoading(),
    }),
    computation: ({ all, jobs, isSettled }, previous) => {
      const last = previous?.value;
      if (last?.isHeld && (last.hasNumbers || !jobs)) return last;
      const sorted = orderSources(
        all ?? [],
        (id) => jobs?.get(id)?.fitting.length ?? 0,
      );
      return {
        ids: sorted.map(({ id }) => id),
        hasNumbers: jobs !== null,
        isHeld: isSettled && all !== null,
      };
    },
  });

  private readonly cards = computed(() => {
    const all = this.sources.all();
    if (!all) return null;
    const jobs = this.jobs();
    const left = new Map(all.map((source) => [source.id, source]));
    const ordered = this.order().ids.flatMap((id) => {
      const source = left.get(id);
      left.delete(id);
      return source ?? [];
    });
    // One that is new since then goes last.
    return [...ordered, ...left.values()].map((source) => {
      const own = jobs && (jobs.get(source.id) ?? NO_JOBS);
      const counts = own && {
        software: own.software,
        fits: own.fitting.length,
      };
      return { source, jobs: own, counts };
    });
  });

  /**
   * A site that he turns off, or that is read, can leave the mark that he looks
   * at. Its card stays until he changes a filter, so that he can undo it there.
   */
  private readonly shown = linkedSignal<
    { filters: SourceFilters; passing: string[]; isSettled: boolean },
    Shown
  >({
    source: () => ({
      filters: this.filters(),
      passing: filterSites(this.cards() ?? [], this.filters()).map(
        ({ source }) => source.id,
      ),
      isSettled: this.order().isHeld,
    }),
    computation: ({ filters, passing, isSettled }, previous) => {
      const isSame = previous?.source.filters === filters;
      const kept = isSame && previous.value.isHeld ? previous.value.ids : [];
      return { ids: new Set([...kept, ...passing]), isHeld: isSettled };
    },
  });

  /** The ones of each side, without a side that has no sites. */
  private readonly sections = computed(() => {
    const { ids } = this.shown();
    const all = (this.cards() ?? []).filter(({ source }) => ids.has(source.id));
    return SECTIONS.map(({ id, title }) => {
      const cards = all.filter(({ source }) => sectionOf(source) === id);
      const fits = countFitting(cards.flatMap(({ jobs }) => jobs ?? []));
      // One that is not known can have some, so there is no zero.
      const isKnown =
        fits > 0 ||
        cards.every(({ source, jobs }) => jobs && isCountKnown(source, jobs));
      const text = sectionText(cards.length, isKnown ? fits : null);
      return { id, title, cards, text };
    }).filter(({ cards }) => cards.length > 0);
  });

  /** The sites with their filters. Null while there are none. */
  protected readonly list = computed(() => {
    const all = this.cards();
    if (!all?.length) return null;
    const filters = this.filters();
    const sections = this.sections();
    const count = sections.reduce((sum, { cards }) => sum + cards.length, 0);
    const empty = count === 0 ? this.whyEmpty(all, filters) : null;
    return {
      countries: [{ title: null, options: countryOptions(all, filters) }],
      country: countryName(filters.country),
      views: countViews(all, filters),
      sections,
      empty,
      status:
        empty === COUNTING || empty === NOT_COUNTED
          ? empty.title
          : `${count} ${count === 1 ? 'sitio' : 'sitios'} en la lista`,
      isCounting: empty === COUNTING,
    };
  });

  /** The bar is there from the start, with what the URL already says. */
  protected readonly bar = computed(() => {
    const list = this.list();
    if (list) return { ...list, isWaiting: false };
    if (!this.sources.isWaiting()) return null;
    const filters = this.filters();
    return {
      countries: [{ title: null, options: countryOptions([], filters) }],
      country: countryName(filters.country),
      views: countViews(null, filters),
      isWaiting: true,
    };
  });

  /** It changes when a site was read. */
  private readonly lastEnds = computed(
    () =>
      this.sources
        .all()
        ?.map(({ lastRun }) => lastRun?.finishedAt)
        .join() ?? null,
  );

  private readonly isReading = computed(
    () => this.sources.all()?.some(({ isRunning }) => isRunning) ?? false,
  );

  constructor() {
    this.refresh();

    // Each answer, good or bad, starts the wait for the next question.
    effect((onCleanup) => {
      const isWaiting = this.sources.isLoading();
      if (!this.isReading() || !this.isVisible() || isWaiting) return;
      const timer = setTimeout(() => this.sources.refresh(), POLL_MS);
      onCleanup(() => clearTimeout(timer));
    });

    // A read can store new openings and close others.
    let counted: string | null = null;
    effect(() => {
      const ends = this.lastEnds();
      if (counted !== null && ends !== counted) {
        untracked(() => this.published.refresh());
      }
      counted = ends;
    });

    // With new data, the times are the ones of now too.
    effect(() => {
      this.sources.all();
      this.now.set(new Date());
    });
  }

  private whyEmpty(sites: readonly Site[], filters: SourceFilters): Why {
    if (!isWaitingForJobs(sites, filters.view)) {
      return emptySites(sites, filters);
    }
    return this.published.hasFailed() ? NOT_COUNTED : COUNTING;
  }

  protected chooseView(value: string): void {
    void this.filterBy({ ver: viewAddress(value) });
  }

  /** From a button that goes away, so the focus goes to what it shows. */
  protected async showAll(): Promise<void> {
    await this.filterBy(addressOf(readFilters('', '', '')));
    afterNextRender(
      {
        write: () =>
          this.document
            .getElementById(`sitios-${this.sections()[0]?.id}`)
            ?.focus({ preventScroll: true }),
      },
      { injector: this.injector },
    );
  }

  protected refresh(): void {
    this.sources.refresh();
    this.published.refresh();
  }

  protected followVisibility(): void {
    this.isVisible.set(!this.document.hidden);
  }
}
