import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Icon } from '../shared/icon';
import { LoadError } from '../shared/load-error';
import { Sources } from './data/sources';
import { findNextRead } from './domain/read-times';
import { summaryText } from './domain/source-state';
import { SourceCard } from './source-card';

/** Between two questions to the API while it reads a site. */
const POLL_MS = 2000;
/** The page says how many minutes are left to read a site again. */
const CLOCK_MS = 10_000;

/** The sites where the openings come from. */
@Component({
  selector: 'app-sources-page',
  imports: [Icon, LoadError, SourceCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:visibilitychange)': 'followVisibility()' },
  templateUrl: './sources-page.html',
  styleUrl: './sources-page.css',
})
export class SourcesPage {
  protected readonly sources = inject(Sources);

  private readonly document = inject(DOCUMENT);
  private readonly isVisible = signal(!this.document.hidden);
  protected readonly now = signal(new Date());

  protected readonly summary = computed(() => {
    const all = this.sources.all();
    if (!all) return null;
    const on = all.filter(({ enabled }) => enabled).length;
    return {
      ...summaryText(all),
      on: `${on} de ${all.length}`,
      next: findNextRead(all, this.now()),
    };
  });

  private readonly isReading = computed(
    () => this.sources.all()?.some(({ isRunning }) => isRunning) ?? false,
  );

  constructor() {
    this.sources.refresh();

    // Each answer, good or bad, starts the wait for the next question.
    effect((onCleanup) => {
      const isWaiting = this.sources.isLoading();
      if (!this.isReading() || !this.isVisible() || isWaiting) return;
      const timer = setTimeout(() => this.sources.refresh(), POLL_MS);
      onCleanup(() => clearTimeout(timer));
    });

    // With new data, the times are the ones of now too.
    effect(() => {
      this.sources.all();
      this.now.set(new Date());
    });
    const clock = setInterval(() => this.now.set(new Date()), CLOCK_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(clock));
  }

  protected followVisibility(): void {
    this.isVisible.set(!this.document.hidden);
  }
}
