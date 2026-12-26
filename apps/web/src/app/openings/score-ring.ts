import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { Match } from './domain/opening';

/** The score in a ring that is as full as it is good. */
@Component({
  selector: 'app-score-ring',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.--size.px]': 'size()', '[class]': 'match()?.level' },
  template: `
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="45" />
      @if (match()?.score; as score) {
        <circle
          class="value"
          cx="50"
          cy="50"
          r="45"
          pathLength="100"
          [style.--score]="score"
        />
      }
    </svg>
    @if (match(); as match) {
      <span class="text">
        <span class="visually-hidden">Puntaje </span>
        <b>{{ match.score }}</b>
        <small [class.visually-hidden]="size() < 100">de 100</small>
      </span>
    } @else {
      <span class="visually-hidden">Sin puntaje</span>
      <b aria-hidden="true">…</b>
    }
  `,
  styleUrl: './score-ring.css',
})
export class ScoreRing {
  /** Null until the AI reads the opening. */
  readonly match = input.required<Pick<Match, 'score' | 'level'> | null>();
  readonly size = input.required<number>();
}
