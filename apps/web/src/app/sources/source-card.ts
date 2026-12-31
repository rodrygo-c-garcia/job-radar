import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { toNormalCase } from '../openings/domain/normal-case';
import type { SourceJobs } from '../openings/domain/jobs-by-source';
import { ScoreRing } from '../openings/score-ring';
import { Icon, type IconName } from '../shared/icon';
import { Sources } from './data/sources';
import { whyNotNow } from './domain/manual-read';
import { ownNextReadText } from './domain/read-times';
import type { Source } from './domain/source';
import { numbersOf } from './domain/source-numbers';
import { countryText } from './domain/source-sections';
import { sourceState, type StateKind } from './domain/source-state';

const STATE_ICONS: Record<StateKind, IconName> = {
  good: 'check',
  reading: 'refresh',
  off: 'pause',
  down: 'alert',
  doubtful: 'alert',
};

/** The sites with jobs of many companies. Each other one is of a company. */
const MANY_COMPANIES = ['trabajito', 'getonbrd', 'himalayas'];

/** The jobs that fit, until the user asks for the rest. */
const FIRST_JOBS = 3;

/** One site: what it has for the user, how it is and what he can do with it. */
@Component({
  selector: 'app-source-card',
  imports: [Icon, RouterLink, ScoreRing],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'card',
    '[class.cream]': 'fits().length > 0',
    '[class.compact]': 'fits().length === 0',
  },
  templateUrl: './source-card.html',
  styleUrl: './source-card.css',
})
export class SourceCard {
  readonly source = input.required<Source>();
  /** All of them, because they are read one at a time. */
  readonly all = input.required<Source[]>();
  readonly now = input.required<Date>();
  /** Null while they are not known. */
  readonly jobs = input.required<SourceJobs | null>();
  /** Whether they are not known because the API did not say them. */
  readonly hasFailed = input.required<boolean>();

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
  protected readonly country = computed(() => countryText(this.source()));
  protected readonly state = computed(() => {
    const state = sourceState(this.source(), this.now());
    return { ...state, icon: STATE_ICONS[state.kind] };
  });
  protected readonly numbers = computed(() => {
    const jobs = this.jobs();
    return numbersOf(
      this.source(),
      jobs && { software: jobs.software, fits: jobs.fitting.length },
    );
  });
  protected readonly fits = computed(() =>
    (this.jobs()?.fitting ?? []).map(({ opening, match }) => ({
      id: opening.id,
      title: toNormalCase(opening.title),
      match,
    })),
  );
  protected readonly isExpanded = signal(false);
  protected readonly shown = computed(() =>
    this.isExpanded() ? this.fits() : this.fits().slice(0, FIRST_JOBS),
  );
  /** What the button of the rest does. Null when there is no rest. */
  protected readonly moreText = computed(() => {
    const rest = this.fits().length - FIRST_JOBS;
    if (rest <= 0) return null;
    return this.isExpanded() ? 'Ver menos' : `Ver ${rest} más`;
  });
  /** With a change on its way, the one that was read is not true any more. */
  protected readonly ownNextRead = computed(() =>
    this.sources.isSaving(this.source().id)
      ? null
      : ownNextReadText(this.source(), this.all(), this.now()),
  );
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
