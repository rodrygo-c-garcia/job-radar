import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { Icon, type IconName } from '../shared/icon';
import { Sources } from './data/sources';
import { whyNotNow } from './domain/manual-read';
import type { Source } from './domain/source';
import {
  lastRunText,
  nextRunText,
  sourceState,
  type StateKind,
} from './domain/source-state';

const STATE_ICONS: Record<StateKind, IconName> = {
  good: 'check',
  reading: 'refresh',
  off: 'pause',
  down: 'alert',
  doubtful: 'alert',
};

/** The sites with jobs of many companies. Each other one is of a company. */
const MANY_COMPANIES = ['trabajito'];

/** One site: how it is, and what the user can do with it. */
@Component({
  selector: 'app-source-card',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'card' },
  templateUrl: './source-card.html',
  styleUrl: './source-card.css',
})
export class SourceCard {
  readonly source = input.required<Source>();
  /** All of them, because they are read one at a time. */
  readonly all = input.required<Source[]>();
  readonly now = input.required<Date>();

  protected readonly sources = inject(Sources);

  /**
   * The name of the site stands out from the rest of its address. A name that is
   * not an address goes with the site of its jobs.
   */
  protected readonly address = computed(() => {
    const { name } = this.source();
    const dot = name.indexOf('.');
    if (dot === -1) {
      const { hostname } = new URL(this.link());
      return { site: name, domain: hostname.replace(/^www\./, '') };
    }
    return { site: name.slice(0, dot), domain: name.slice(dot) };
  });
  protected readonly link = computed(() => {
    const { name, url } = this.source();
    return url ?? `https://${name}`;
  });
  protected readonly siteIcon = computed<IconName>(() =>
    MANY_COMPANIES.includes(this.source().id) ? 'globe' : 'building',
  );
  protected readonly state = computed(() => {
    const state = sourceState(this.source(), this.now());
    return { ...state, icon: STATE_ICONS[state.kind] };
  });
  protected readonly lastRun = computed(() =>
    lastRunText(this.source(), this.now()),
  );
  protected readonly nextRun = computed(() =>
    nextRunText(this.source(), this.now()),
  );
  /** A failed read counts nothing, which is not the same as zero. */
  protected readonly counts = computed(() => {
    const { lastRun } = this.source();
    return lastRun && lastRun.status !== 'failed' ? lastRun : null;
  });
  protected readonly whyNot = computed(() =>
    this.sources.isSaving(this.source().id)
      ? 'Guardando el cambio'
      : whyNotNow(this.source(), this.all(), this.now()),
  );

  protected read(): void {
    // Not `disabled`, which would take the focus away from who pressed it.
    if (this.whyNot() === null) void this.sources.read(this.source());
  }
}
