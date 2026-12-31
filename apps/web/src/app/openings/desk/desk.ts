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
  signal,
  untracked,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Profile } from '../../profile/profile';
import { injectFilterAddress } from '../../shared/filter-address';
import { Icon } from '../../shared/icon';
import { LoadError } from '../../shared/load-error';
import { Sources } from '../../sources/data/sources';
import { NextRead } from '../../sources/next-read';
import { Marks } from '../data/marks';
import { Openings } from '../data/openings';
import { closingTag } from '../domain/dates';
import { emptyList } from '../domain/empty-list';
import {
  addressOf,
  countViews,
  type FilterChange,
  filterJobs,
  type Filters,
} from '../domain/filters';
import { groupJobs } from '../domain/groups';
import {
  greetingOf,
  pickClosingSoon,
  pickFeatured,
} from '../domain/highlights';
import { isInView, isToDecide, readView } from '../domain/mark';
import { toNormalCase } from '../domain/normal-case';
import type { Place } from '../domain/place';
import {
  placeName,
  readWhere,
  type Where,
  wrongCityText,
} from '../domain/where';
import { hiddenText, splitShown } from '../domain/shown';
import { whereGroups } from '../domain/where-options';
import { JobFacts } from '../job-facts';
import { ScoreHelp } from '../score-help/score-help';
import { ScoreRing } from '../score-ring';
import { FeaturedJob } from './featured-job';
import { FeaturedJobSkeleton } from './featured-job-skeleton';
import { JobFilters } from './job-filters';
import { JobRow } from './job-row';
import { JobRowSkeleton } from './job-row-skeleton';
import { Radar } from './radar';

/** The id of the title of the list, for the links that go to it. */
const LIST = 'todas';

/** What to decide today, and then every job with its filters. */
@Component({
  selector: 'app-desk',
  imports: [
    FeaturedJob,
    FeaturedJobSkeleton,
    Icon,
    JobFacts,
    JobFilters,
    JobRow,
    JobRowSkeleton,
    LoadError,
    NextRead,
    Radar,
    RouterLink,
    ScoreHelp,
    ScoreRing,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './desk.html',
  styleUrl: './desk.css',
})
export class Desk {
  /** From the URL, as the user or a link wrote them. */
  readonly q = input<string>();
  readonly pais = input<string>();
  readonly lugar = input<string>();
  readonly ver = input<string>();

  protected readonly list = inject(Openings).list;
  protected readonly sources = inject(Sources);
  protected readonly filterBy: (
    change: FilterChange,
    replaceUrl?: boolean,
  ) => Promise<boolean> = injectFilterAddress();

  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly marks = inject(Marks);
  private readonly profile = inject(Profile);

  protected readonly text = computed(() => this.q() ?? '');
  private readonly asked = computed(() => readWhere(this.pais(), this.lugar()));
  protected readonly view = computed(() => readView(this.ver()));
  private readonly filters = computed((): Filters => ({
    text: this.text(),
    where: this.asked().where,
    view: this.view(),
  }));

  /** A city of the URL that was not of its country. Null when he moves on. */
  private readonly wrongCity = signal<{ city: Place; where: Where } | null>(
    null,
  );
  protected readonly notice = computed(() => {
    const wrong = this.wrongCity();
    return (
      wrong && {
        text: wrongCityText(wrong.city, wrong.where),
        link: `Ver ${placeName(wrong.city)}`,
        change: { pais: 'bo', lugar: wrong.city },
      }
    );
  });

  protected readonly hello = computed(() => {
    const name = this.profile.displayName();
    return name ? `Hola, ${name}.` : 'Hola.';
  });

  /** The part above the list, with the marks of now. Null until it is read. */
  protected readonly today = computed(() => {
    const reading = this.list.last();
    if (!reading) return null;
    const now = reading.at;
    const { shown: jobs, hidden } = splitShown(
      this.marks.apply(reading.value),
      now,
    );
    const featured = pickFeatured(jobs, now);
    return {
      now,
      jobs,
      notShown: hiddenText(hidden),
      featured,
      greeting: greetingOf(jobs, now),
      hasToDecide: jobs.some((job) => isToDecide(job, now)),
      closingSoon: pickClosingSoon(jobs, featured, now).map((job) => ({
        ...job,
        id: job.opening.id,
        title: toNormalCase(job.opening.title),
        closing: closingTag(job.opening, now),
      })),
    };
  });

  protected readonly isWaiting = computed(
    () => !this.today() && !this.list.hasFailed(),
  );

  /** What the radar and the list show, which is nothing until it is read. */
  protected readonly known = computed(
    () => this.today() ?? { jobs: [], now: new Date() },
  );

  protected readonly filtered = computed(() => {
    const { jobs, now } = this.known();
    const filters = this.filters();
    const passing = filterJobs(jobs, filters);
    const visible = passing.filter((job) => isInView(job, filters.view, now));
    return {
      where: filters.where,
      places: whereGroups(jobs, filters, now),
      views: countViews(this.today() && passing, now),
      groups: groupJobs(visible, now),
      count: visible.length,
    };
  });

  /** Why nothing passes. Null when something does, or when there is nothing. */
  protected readonly empty = computed(() => {
    const today = this.today();
    if (!today || today.jobs.length === 0 || this.filtered().count > 0) {
      return null;
    }
    const filters = this.filters();
    const { title, why, ways } = emptyList(today.jobs, filters, today.now);
    return {
      title,
      why,
      isUpToDate: Object.values(addressOf(filters)).every((one) => !one.trim()),
      ways: ways.map((way) => ({
        text: way.text,
        change: addressOf(way.filters),
      })),
    };
  });

  constructor() {
    this.refresh();

    // The country wins, and the URL says what is there to see.
    effect(() => {
      const { where, isWrong, city } = this.asked();
      untracked(() => {
        if (isWrong) {
          this.wrongCity.set(city && { city, where });
          void this.filterBy({ pais: where.country ?? '', lugar: '' }, true);
        } else if (this.wrongCity()?.where.country !== where.country) {
          this.wrongCity.set(null);
        }
      });
    });

    if (inject(ActivatedRoute).snapshot.fragment === LIST) this.arriveAtList();
  }

  /** From a link of another page, once the list is there. */
  private arriveAtList(): void {
    const arrival = effect(() => {
      if (!this.today()) return;
      arrival.destroy();
      // Without it in the URL, going back returns to where he was.
      void untracked(() => this.filterBy({}, true)).then(() => this.goTo(LIST));
    });
  }

  protected refresh(): void {
    this.list.refresh();
    this.sources.refresh();
  }

  protected retry(): void {
    this.refresh();
    // With the API down, its name is not known either.
    this.profile.refresh();
  }

  /** The other filters can hide what it goes to, so they go away first. */
  protected async goToList(event: Event, id: string, pais = ''): Promise<void> {
    event.preventDefault();
    await this.filterBy({ q: '', pais, lugar: '', ver: '' });
    this.goTo(id);
  }

  /** From a button that goes away with what it changes. */
  protected async leaveTo(change: FilterChange): Promise<void> {
    await this.filterBy(change);
    this.goTo(LIST, false);
  }

  private goTo(id: string, isFar = true): void {
    afterNextRender(
      {
        write: () => {
          const heading = this.document.getElementById(id);
          if (isFar) heading?.scrollIntoView();
          heading?.focus({ preventScroll: true });
        },
      },
      { injector: this.injector },
    );
  }
}
