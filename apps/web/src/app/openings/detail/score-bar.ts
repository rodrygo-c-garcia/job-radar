import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { Icon } from '../../shared/icon';
import type { ScoreBar as Bar } from '../domain/score-bar';
import { isKnownGroup } from '../domain/score-groups';

/** How a score is made: its parts in a bar, and then each one in words. */
@Component({
  selector: 'app-score-bar',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './score-bar.html',
  styleUrl: './score-bar.css',
})
export class ScoreBar {
  readonly bar = input.required<Bar>();
  /** After the brake. */
  readonly score = input.required<number>();
  readonly helped = output();

  /** Each part with the tone that it has in every place. */
  protected readonly tones = computed(() =>
    this.bar().groups.map(({ name }) =>
      isKnownGroup(name) ? `var(--tone-${name})` : 'var(--mute)',
    ),
  );

  /** On the side of the mark with more room for its text. */
  protected readonly isTextBefore = computed(
    () => (this.bar().brake?.limit ?? 0) > 55,
  );
}
