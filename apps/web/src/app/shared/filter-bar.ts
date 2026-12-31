import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { Icon } from './icon';

export interface FilterOption {
  /** What tells one from another. */
  id: string;
  name: string;
  /** What he will see with it. Null when it is not known. */
  count: number | null;
}

export interface FilterGroup {
  /** Null for the ones that go without a title. */
  title: string | null;
  options: readonly FilterOption[];
}

export interface FilterMark {
  value: string;
  name: string;
  /** Null when it is not known. */
  count: number | null;
}

/** The search, one question and the marks over a list. One for each page. */
@Component({
  selector: 'app-filter-bar',
  imports: [Icon, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.inert]': "isWaiting() ? '' : null" },
  templateUrl: './filter-bar.html',
  styleUrl: './filter-bar.css',
})
export class FilterBar {
  readonly text = input.required<string>();
  readonly placeholder = input.required<string>();
  readonly searchLabel = input.required<string>();
  readonly question = input.required<string>();
  /** What the user can choose now, as the answer. */
  readonly groups = input.required<readonly FilterGroup[]>();
  readonly chosenId = input.required<string>();
  /** The name of the chosen one when the list is closed. */
  readonly chosenName = input.required<string>();
  /** What the options count. */
  readonly unit = input.required<{ one: string; many: string }>();
  readonly marks = input.required<readonly FilterMark[]>();
  readonly chosenMark = input.required<string>();
  /** Without data there is nothing to filter: it only says what is asked. */
  readonly isWaiting = input(false);

  readonly textChanged = output<string>();
  /** The id of an option. */
  readonly chosen = output<string>();
  /** The value of a mark. */
  readonly markChanged = output<string>();

  /** Ahead of the URL while the user writes. */
  protected readonly written = linkedSignal(() => this.text());

  /** With the type that a template loses. */
  protected optionsOf(group: FilterGroup): readonly FilterOption[] {
    return group.options;
  }

  protected write(event: Event): void {
    const { value } = event.target as HTMLInputElement;
    this.written.set(value);
    this.textChanged.emit(value);
  }

  protected choose(event: Event): void {
    this.chosen.emit((event.target as HTMLSelectElement).value);
  }
}
