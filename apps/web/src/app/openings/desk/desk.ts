import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Profile } from '../../profile/profile';
import { Icon } from '../../shared/icon';
import { LoadError } from '../../shared/load-error';
import { Sources } from '../../sources/data/sources';
import { Marks } from '../data/marks';
import { Openings } from '../data/openings';
import { closingOf } from '../domain/dates';
import { countViews, filterJobs } from '../domain/filters';
import { groupJobs } from '../domain/groups';
import { fitText, pickClosingSoon, pickFeatured } from '../domain/highlights';
import { isInView, isToDecide, readView } from '../domain/mark';
import { toNormalCase } from '../domain/normal-case';
import { readPlace } from '../domain/place';
import { ScoreRing } from '../score-ring';
import { FeaturedJob } from './featured-job';
import { type FilterChange, JobFilters } from './job-filters';
import { JobRow } from './job-row';
import { Radar } from './radar';

/** What to decide today, and then every job with its filters. */
@Component({
  selector: 'app-desk',
  imports: [
    FeaturedJob,
    Icon,
    JobFilters,
    JobRow,
    LoadError,
    Radar,
    RouterLink,
    ScoreRing,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './desk.html',
  styleUrl: './desk.css',
})
export class Desk {
  /** From the URL, as the user or a link wrote them. */
  readonly q = input<string>();
  readonly lugar = input<string>();
  readonly ver = input<string>();

  protected readonly list = inject(Openings).list;
  protected readonly sources = inject(Sources);

  private readonly router = inject(Router);
  private readonly marks = inject(Marks);
  private readonly profile = inject(Profile);

  protected readonly text = computed(() => this.q() ?? '');
  protected readonly place = computed(() => readPlace(this.lugar()));
  protected readonly view = computed(() => readView(this.ver()));
  protected readonly isFiltered = computed(
    () => this.text().trim() !== '' || this.place() !== null,
  );

  protected readonly hello = computed(() => {
    const name = this.profile.displayName();
    return name ? `Hola, ${name}.` : 'Hola.';
  });

  /** The part above the list, with the marks of now. Null until it is read. */
  protected readonly today = computed(() => {
    const reading = this.list.last();
    if (!reading) return null;
    const now = reading.at;
    const jobs = reading.value.map((job) => {
      const mark = this.marks.of(job);
      return mark === job.mark ? job : { ...job, mark };
    });
    const featured = pickFeatured(jobs, now);
    return {
      now,
      jobs,
      featured,
      fit: fitText(jobs, now),
      hasToDecide: jobs.some((job) => isToDecide(job, now)),
      closingSoon: pickClosingSoon(jobs, featured, now).map((job) => ({
        id: job.opening.id,
        title: toNormalCase(job.opening.title),
        match: job.match,
        closing: closingOf(job.opening, now),
      })),
    };
  });

  protected readonly filtered = computed(() => {
    const { jobs, now } = this.today() ?? { jobs: [], now: new Date() };
    const passing = filterJobs(jobs, {
      text: this.text(),
      place: this.place(),
    });
    const visible = passing.filter((job) => isInView(job, this.view(), now));
    return {
      views: countViews(passing, now),
      groups: groupJobs(visible, now),
      count: visible.length,
    };
  });

  constructor() {
    this.refresh();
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

  protected filterBy(change: FilterChange): void {
    void this.router.navigate([], {
      queryParams: Object.fromEntries(
        Object.entries(change).map(([name, value]) => [name, value || null]),
      ),
      queryParamsHandling: 'merge',
      // Going back would undo a search letter by letter.
      replaceUrl: 'q' in change,
    });
  }
}
