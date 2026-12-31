import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { FilterBar } from '../../shared/filter-bar';
import {
  type CountedView,
  type FilterChange,
  viewAddress,
  whereAddress,
} from '../domain/filters';
import type { View } from '../domain/mark';
import { type Where, whereKey, whereName } from '../domain/where';
import type { WhereGroup } from '../domain/where-options';

@Component({
  selector: 'app-job-filters',
  imports: [FilterBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-filter-bar
      placeholder="Puesto o empresa"
      searchLabel="Buscar por puesto o empresa"
      question="¿Dónde?"
      [text]="text()"
      [groups]="places()"
      [chosenId]="chosenId()"
      [chosenName]="chosenName()"
      [unit]="{ one: 'vacante', many: 'vacantes' }"
      [marks]="views()"
      [chosenMark]="view().value"
      [isWaiting]="isWaiting()"
      (textChanged)="changed.emit({ q: $event })"
      (chosen)="chooseWhere($event)"
      (markChanged)="chooseView($event)"
    />
  `,
  styles: `
    :host {
      display: block;
    }
  `,
})
export class JobFilters {
  readonly text = input.required<string>();
  readonly where = input.required<Where>();
  /** What the user can choose now. */
  readonly places = input.required<WhereGroup[]>();
  readonly view = input.required<View>();
  readonly views = input.required<CountedView[]>();
  /** Until the jobs are read. */
  readonly isWaiting = input.required<boolean>();
  readonly changed = output<FilterChange>();

  protected readonly chosenId = computed(() => whereKey(this.where()));
  protected readonly chosenName = computed(() => whereName(this.where()));

  protected chooseWhere(id: string): void {
    const chosen = this.places()
      .flatMap(({ options }) => options)
      .find((option) => option.id === id);
    if (chosen) this.changed.emit(whereAddress(chosen.where));
  }

  protected chooseView(value: string): void {
    const view = this.views().find((one) => one.value === value);
    if (view) this.changed.emit({ ver: viewAddress(view) });
  }
}
