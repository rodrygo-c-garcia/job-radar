import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { formatPoints, type ScoreBar as Bar } from '../domain/score-bar';

/** The points of each group in a row, and where the brake cuts them. */
@Component({
  selector: 'app-score-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './score-bar.html',
  styleUrl: './score-bar.css',
})
export class ScoreBar {
  readonly bar = input.required<Bar>();
  /** Whether a group is missing, so the others were taken to 100. */
  readonly isScaled = input.required<boolean>();

  protected readonly format = formatPoints;

  /** On the side of the mark with more room for its text. */
  protected readonly isTextBefore = computed(
    () => (this.bar().brake?.limit ?? 0) > 55,
  );
}
