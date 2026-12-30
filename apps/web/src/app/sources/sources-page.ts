import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DOCUMENT,
  effect,
  inject,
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
import { Icon } from '../shared/icon';
import { LoadError } from '../shared/load-error';
import { Sources } from './data/sources';
import { isCountKnown } from './domain/source-numbers';
import { orderSources } from './domain/source-order';
import { SECTIONS, sectionOf, sectionText } from './domain/source-sections';
import { summaryText } from './domain/source-state';
import { NextRead } from './next-read';
import { SourceCard } from './source-card';

/** Between two questions to the API while it reads a site. */
const POLL_MS = 2000;
/** Of a site without openings of software in his places. */
const NO_JOBS: SourceJobs = { software: 0, fitting: [] };

interface Order {
  ids: string[];
  /** Whether it knows how many jobs of each site fit him. */
  hasNumbers: boolean;
  /** Whether it stays until the user leaves. */
  isHeld: boolean;
}

/** The sites where the openings come from. */
@Component({
  selector: 'app-sources-page',
  imports: [Icon, LoadError, NextRead, SourceCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:visibilitychange)': 'followVisibility()' },
  templateUrl: './sources-page.html',
  styleUrl: './sources-page.css',
})
export class SourcesPage {
  protected readonly sources = inject(Sources);

  protected readonly published = inject(Openings).published;

  private readonly marks = inject(Marks);
  private readonly document = inject(DOCUMENT);
  private readonly isVisible = signal(!this.document.hidden);
  /** It says how many minutes are left to read a site again. */
  protected readonly now = injectNow();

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
    return [...ordered, ...left.values()].map((source) => ({
      source,
      jobs: jobs && (jobs.get(source.id) ?? NO_JOBS),
    }));
  });

  /** The ones of each side, without a side that has no sites. */
  protected readonly sections = computed(() => {
    const all = this.cards();
    if (!all) return null;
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

  protected refresh(): void {
    this.sources.refresh();
    this.published.refresh();
  }

  protected followVisibility(): void {
    this.isVisible.set(!this.document.hidden);
  }
}
