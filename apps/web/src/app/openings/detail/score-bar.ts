import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { formatPoints, type ScoreBar as Bar } from '../domain/score-bar';

const NUMBERS = [0, 25, 50, 75, 100];
const TICKS = Array.from({ length: 21 }, (_, index) => index * 5);

/** The tape of one opening: a part per group, and where the limit cuts it. */
@Component({
  selector: 'app-score-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './score-bar.html',
  styleUrl: './score-bar.css',
})
export class ScoreBar {
  readonly bar = input.required<Bar>();

  protected readonly numbers = NUMBERS;
  protected readonly ticks = TICKS;
  protected readonly format = formatPoints;

  /** On the side of the mark with more room for its text. */
  protected readonly isLabelBefore = computed(
    () => (this.bar().brake?.limit ?? 0) > 50,
  );
}
