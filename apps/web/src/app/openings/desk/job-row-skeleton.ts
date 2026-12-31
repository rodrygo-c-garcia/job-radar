import { ChangeDetectionStrategy, Component } from '@angular/core';

/** The shape of `JobRow`, in its same boxes. */
@Component({
  selector: 'li[app-job-row-skeleton]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <i class="shape round"></i>
    <div>
      <h4>
        <i class="shape line"></i>
        <i class="shape line narrow"></i>
      </h4>
      <div class="about">
        <i class="shape line note"></i>
        <i class="shape line narrow note"></i>
        <i class="shape line narrow note"></i>
      </div>
    </div>
    <div class="state"><i class="shape line"></i></div>
    <i class="circle small shape"></i>
  `,
  styleUrl: './job-row.css',
  styles: `
    .round {
      width: 58px;
      height: 58px;
    }

    h4 .line {
      width: 20em;
    }

    .note {
      width: 26em;
    }

    h4 .narrow,
    .about .narrow {
      width: 60%;
    }

    .state .line {
      width: 9em;
    }
  `,
})
export class JobRowSkeleton {}
