import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../shared/icon';
import { noteOf } from '../domain/groups';
import { MARK_NAMES } from '../domain/mark';
import { toNormalCase } from '../domain/normal-case';
import type { Job } from '../domain/opening';
import { JobFacts } from '../job-facts';
import { JobLimits } from '../job-limits';
import { ScoreRing } from '../score-ring';

@Component({
  // An attribute, so that the list has its items as children.
  selector: 'li[app-job-row]',
  imports: [Icon, JobFacts, JobLimits, RouterLink, ScoreRing],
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
  protected readonly note = computed(() => noteOf(this.job(), this.now()));
  protected readonly markName = computed(
    () => MARK_NAMES[this.job().mark.status],
  );
}
