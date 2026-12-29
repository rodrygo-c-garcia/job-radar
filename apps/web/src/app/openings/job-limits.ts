import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { Icon } from '../shared/icon';
import { limitsOf } from './domain/groups';
import type { Job } from './domain/opening';

/** What sets the highest score of a job, each one with a warning. */
@Component({
  selector: 'app-job-limits',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (limits().length > 0) {
      <ul role="list">
        @for (limit of limits(); track limit) {
          <li>
            <app-icon name="warning" />
            <span
              ><span class="visually-hidden">Limitante: </span>{{ limit }}</span
            >
          </li>
        }
      </ul>
    }
  `,
  styleUrl: './job-limits.css',
})
export class JobLimits {
  readonly job = input.required<Job>();

  protected readonly limits = computed(() => limitsOf(this.job()));
}
