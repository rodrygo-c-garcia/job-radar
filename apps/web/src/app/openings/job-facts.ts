import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { Icon, type IconName } from '../shared/icon';
import { type Fact, type FactPart, factsOf } from './domain/facts';
import type { Opening, Workplace } from './domain/opening';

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
          <span
            >{{ fact.text }}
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
  readonly opening = input.required<Opening>();
  readonly now = input.required<Date>();
  /** What the AI read of the place, when it did. */
  readonly workplace = input<Workplace | null>();
  /** In the order to show them. */
  readonly parts = input.required<FactPart[]>();

  /** What does not fit is cut, so that several of them look the same. */
  readonly isOneLine = input(false);

  protected readonly icons = FACT_ICONS;
  protected readonly facts = computed(() =>
    factsOf(this.opening(), this.parts(), this.now(), this.workplace() ?? null),
  );
}
