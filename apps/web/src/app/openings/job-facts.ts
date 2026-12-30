import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { Icon, type IconName } from '../shared/icon';
import { oldestPostedAt } from './domain/dates';
import { type Fact, type FactPart, factsOf } from './domain/facts';
import type { Job } from './domain/opening';

const FACT_ICONS: Record<Fact['kind'], IconName> = {
  company: 'building',
  place: 'pin',
  remote: 'globe',
  posted: 'calendar',
  found: 'search',
  closing: 'clock',
};

/** Who publishes a job, where it is and its dates, each with its look. */
@Component({
  selector: 'app-job-facts',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- The commas are for who listens to it or copies it. -->
    <p [class.one-line]="isOneLine()">
      @for (fact of facts(); track fact.kind) {
        <span [class]="fact.kind" [class.urgent]="fact.isUrgent">
          <app-icon [name]="icons[fact.kind]" />
          <span>
            @for (part of partsOf(fact); track $index) {
              <span [class.abroad]="part === fact.abroad">{{ part }}</span>
            }
            @if (fact.tag || !$last) {
              <span class="visually-hidden">, </span>
            }
          </span>
        </span>
        @if (fact.tag; as tag) {
          <span class="recent"
            >{{ tag }}
            @if (!$last) {
              <span class="visually-hidden">, </span>
            }
          </span>
        }
      }
    </p>
  `,
  styleUrl: './job-facts.css',
})
export class JobFacts {
  readonly job = input.required<Pick<Job, 'opening' | 'match' | 'sameJob'>>();
  readonly now = input.required<Date>();
  /** In the order to show them. */
  readonly parts = input.required<FactPart[]>();

  /** What does not fit is cut, so that several of them look the same. */
  readonly isOneLine = input(false);

  /** The text, with the country of a job of another one apart. */
  protected partsOf({ text, abroad }: Fact): string[] {
    if (!abroad) return [text];
    const start = text.indexOf(abroad);
    const end = start + abroad.length;
    return [text.slice(0, start), abroad, text.slice(end)].filter(Boolean);
  }

  protected readonly icons = FACT_ICONS;
  protected readonly facts = computed(() => {
    const job = this.job();
    // Its dates are the ones of the job, not only the ones of this posting.
    const opening = { ...job.opening, postedAt: oldestPostedAt(job) };
    const workplace = job.match?.workplace ?? null;
    return factsOf(opening, this.parts(), this.now(), workplace);
  });
}
