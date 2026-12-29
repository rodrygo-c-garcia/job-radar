import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../shared/icon';
import { TechnologyText } from '../../shared/technology-text';
import { closingOf } from '../domain/dates';
import type { FactPart } from '../domain/facts';
import { LEVEL_NAMES } from '../domain/groups';
import { isLongTitle, toNormalCase } from '../domain/normal-case';
import type { Job } from '../domain/opening';
import { JobFacts } from '../job-facts';
import { JobLimits } from '../job-limits';
import { MarkButtons } from '../marks/mark-buttons';
import { ScoreRing } from '../score-ring';

/** The job to look at first, with what the user can do with it. */
@Component({
  selector: 'app-featured-job',
  imports: [
    Icon,
    JobFacts,
    JobLimits,
    MarkButtons,
    RouterLink,
    ScoreRing,
    TechnologyText,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'card cream enters' },
  templateUrl: './featured-job.html',
  styleUrl: './featured-job.css',
})
export class FeaturedJob {
  readonly job = input.required<Job>();
  readonly now = input.required<Date>();

  protected readonly title = computed(() =>
    toNormalCase(this.job().opening.title),
  );
  protected readonly isLong = computed(() => isLongTitle(this.title()));
  private readonly closing = computed(() =>
    closingOf(this.job().opening, this.now()),
  );
  /** What closes soon matters more than the level. */
  protected readonly tag = computed(() => {
    const level = this.job().match?.level ?? 'low';
    return this.closing().isUrgent
      ? { kind: 'urgent', text: this.closing().text }
      : { kind: level, text: LEVEL_NAMES[level] };
  });
  /** The tag already says a near closing. */
  protected readonly parts = computed((): FactPart[] =>
    this.closing().isUrgent
      ? ['company', 'place', 'age']
      : ['company', 'place', 'age', 'closing'],
  );
}
