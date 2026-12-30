import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { Icon } from '../../shared/icon';
import {
  type CountedView,
  type FilterChange,
  viewAddress,
  whereAddress,
} from '../domain/filters';
import type { View } from '../domain/mark';
import { type Where, whereKey, whereName } from '../domain/where';
import type { WhereGroup, WhereOption } from '../domain/where-options';

@Component({
  selector: 'app-job-filters',
  imports: [Icon, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './job-filters.html',
  styleUrl: './job-filters.css',
})
export class JobFilters {
  readonly text = input.required<string>();
  readonly where = input.required<Where>();
  /** What the user can choose now. */
  readonly places = input.required<WhereGroup[]>();
  readonly view = input.required<View>();
  readonly views = input.required<CountedView[]>();
  readonly changed = output<FilterChange>();

  protected readonly chosenId = computed(() => whereKey(this.where()));
  protected readonly chosenName = computed(() => whereName(this.where()));
  /** Ahead of the URL while the user writes. */
  protected readonly written = linkedSignal(() => this.text());

  /** With the type that a template loses. */
  protected optionsOf(group: WhereGroup): WhereOption[] {
    return group.options;
  }

  protected write(event: Event): void {
    const { value } = event.target as HTMLInputElement;
    this.written.set(value);
    this.changed.emit({ q: value });
  }

  protected chooseWhere(event: Event): void {
    const { value } = event.target as HTMLSelectElement;
    const chosen = this.places()
      .flatMap(({ options }) => options)
      .find(({ id }) => id === value);
    if (chosen) this.changed.emit(whereAddress(chosen.where));
  }

  protected chooseView(view: View): void {
    this.changed.emit({ ver: viewAddress(view) });
  }
}
