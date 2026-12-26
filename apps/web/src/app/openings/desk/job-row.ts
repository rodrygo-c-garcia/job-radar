import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../shared/icon';
import { closingOf } from '../domain/dates';
import { noteOf } from '../domain/groups';
import { MARK_NAMES } from '../domain/mark';
import { toNormalCase } from '../domain/normal-case';
import type { Job } from '../domain/opening';
import { whereText } from '../domain/place';
import { ScoreRing } from '../score-ring';

@Component({
  // An attribute, so that the list has its items as children.
  selector: 'li[app-job-row]',
  imports: [Icon, RouterLink, ScoreRing],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'hoverable' },
  templateUrl: './job-row.html',
  styleUrl: './job-row.css',
})
export class JobRow {
  readonly job = input.required<Job>();
  readonly now = input.required<Date>();

  protected readonly title = computed(() =>
    toNormalCase(this.job().opening.title),
  );
  /** Each part ends as a sentence. */
  protected readonly details = computed(() =>
    [whereText(this.job().opening), noteOf(this.job(), this.now())]
      .filter(Boolean)
      .map((part) => (part.endsWith('.') ? part : `${part}.`))
      .join(' '),
  );
  protected readonly closing = computed(() =>
    closingOf(this.job().opening, this.now()),
  );
  protected readonly markName = computed(
    () => MARK_NAMES[this.job().mark.status],
  );
}
