import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../shared/icon';
import { closingOf } from '../domain/dates';
import { LEVEL_NAMES } from '../domain/groups';
import { isLongTitle, toNormalCase } from '../domain/normal-case';
import type { Job } from '../domain/opening';
import { whereText } from '../domain/place';
import { MarkButtons } from '../marks/mark-buttons';
import { ScoreRing } from '../score-ring';

/** The job to look at first, with what the user can do with it. */
@Component({
  selector: 'app-featured-job',
  imports: [Icon, MarkButtons, RouterLink, ScoreRing],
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
  protected readonly where = computed(() => {
    const where = whereText(this.job().opening);
    return this.closing().isUrgent ? where : `${where}. ${this.closing().text}`;
  });
  protected readonly linkText = computed(() =>
    this.job().match?.level === 'apply'
      ? 'Ver por qué va con vos'
      : 'Ver por qué intentar',
  );
}
