import { ChangeDetectionStrategy, Component } from '@angular/core';

/** The shape of `SourceCard` until its jobs are counted, in its same boxes. */
@Component({
  selector: 'app-source-card-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'card compact' },
  template: `
    <div class="top">
      <i class="shape round"></i>
      <h3>
        <span class="site"><i class="shape line"></i></span>
        <span class="domain"><i class="shape line"></i></span>
      </h3>
      <i class="shape toggle"></i>
    </div>
    <p class="state"><i class="shape line"></i></p>
    <p class="fit"><i class="shape line"></i></p>
    <p class="path">
      <i class="shape line"></i>
      <i class="shape line narrow"></i>
    </p>
    <div class="foot">
      <i class="shape line"></i>
      <i class="circle shape"></i>
    </div>
  `,
  styleUrl: './source-card.css',
  styles: `
    .round {
      width: 46px;
      height: 46px;
    }

    .site .line {
      width: 7em;
    }

    .domain .line {
      width: 5em;
    }

    .toggle {
      width: 62px;
      height: 36px;
      border-radius: 18px;
    }

    .state .line {
      width: 17em;
    }

    .path .line {
      width: 19em;
    }

    .path .narrow {
      width: 8em;
    }

    .foot .line {
      width: 6em;
    }
  `,
})
export class SourceCardSkeleton {}
