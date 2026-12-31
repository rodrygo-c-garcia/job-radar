import { ChangeDetectionStrategy, Component } from '@angular/core';
import { GROUP_NAMES, GROUP_WORDS } from '../domain/score-groups';

/** The shape of `ScoreBar`, in its same boxes. The groups are always these. */
@Component({
  selector: 'app-score-bar-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="head">
      <h2><i class="shape line"></i></h2>
      <span class="help-button"><i class="shape line"></i></span>
    </div>
    <div class="track"></div>
    <ul class="groups">
      @for (group of groups; track group.label) {
        <li>
          <div class="what">
            <strong>{{ group.label }}</strong>
            <p>{{ group.meaning }}</p>
          </div>
          <span class="meter"></span>
          <div class="result">
            <strong><i class="shape line"></i></strong>
            <p><i class="shape line"></i></p>
          </div>
        </li>
      }
    </ul>
  `,
  styleUrl: './score-bar.css',
  styles: `
    li {
      --tone: var(--shape);
    }

    .shape.line {
      width: 10em;
      margin-left: auto;
    }

    @media (width <= 760px) {
      .shape.line {
        width: 6em;
        margin-left: 0;
      }
    }
  `,
})
export class ScoreBarSkeleton {
  protected readonly groups = GROUP_NAMES.map((name) => GROUP_WORDS[name]);
}
