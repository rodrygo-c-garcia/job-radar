import {
  ChangeDetectionStrategy,
  Component,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { Icon } from '../../shared/icon';
import type { CountedView } from '../domain/filters';
import type { View } from '../domain/mark';
import { type Place, PLACES } from '../domain/place';

/** The names of the filters in the URL. An empty one is not there. */
export type FilterChange = Partial<Record<'q' | 'lugar' | 'ver', string>>;

@Component({
  selector: 'app-job-filters',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './job-filters.html',
  styleUrl: './job-filters.css',
})
export class JobFilters {
  readonly text = input.required<string>();
  readonly place = input.required<Place | null>();
  readonly view = input.required<View>();
  readonly views = input.required<CountedView[]>();
  readonly changed = output<FilterChange>();

  protected readonly places = PLACES;
  /** Ahead of the URL while the user writes. */
  protected readonly written = linkedSignal(() => this.text());

  protected write(event: Event): void {
    const { value } = event.target as HTMLInputElement;
    this.written.set(value);
    this.changed.emit({ q: value });
  }

  protected choosePlace(event: Event): void {
    this.changed.emit({ lugar: (event.target as HTMLSelectElement).value });
  }

  protected chooseView({ value }: CountedView): void {
    // The default one stays out of the URL.
    const isDefault = value === this.views()[0]?.value;
    this.changed.emit({ ver: isDefault ? '' : value });
  }
}
