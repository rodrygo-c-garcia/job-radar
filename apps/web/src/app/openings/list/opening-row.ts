import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ScoreTransition } from '../../core/score-transition';
import { closingOf } from '../domain/dates';
import { toNormalCase } from '../domain/normal-case';
import type { ListedOpening } from '../domain/opening';
import { placeText } from '../domain/place';

@Component({
  selector: 'app-opening-row',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './opening-row.html',
  styleUrl: './opening-row.css',
})
export class OpeningRow {
  readonly item = input.required<ListedOpening>();
  readonly now = input.required<Date>();

  readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  private readonly transition = inject(ScoreTransition);

  protected readonly opening = computed(() => this.item().opening);
  protected readonly match = computed(() => this.item().match);
  protected readonly title = computed(() => toNormalCase(this.opening().title));
  protected readonly closing = computed(() =>
    closingOf(this.opening(), this.now()),
  );
  protected readonly companyAndPlace = computed(() =>
    [this.opening().company, placeText(this.opening())]
      .filter(Boolean)
      .join(', '),
  );
  protected readonly isMoving = computed(
    () => this.transition.openingId() === this.opening().id,
  );
}
