import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Skeleton } from '../../shared/skeleton';

/** The shape of `FeaturedJob`, in its same boxes. */
@Component({
  selector: 'app-featured-job-skeleton',
  hostDirectives: [Skeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'card cream' },
  template: `
    <div class="top">
      <i class="shape round"></i>
      <i class="shape tag">&nbsp;</i>
    </div>
    <h2>
      <i class="shape line"></i>
      <i class="shape line short"></i>
    </h2>
    <i class="shape line facts"></i>
    <i class="shape line narrow facts"></i>
    <div class="reason">
      <i class="shape line"></i>
      <i class="shape line short"></i>
    </div>
    <div class="actions">
      <i class="button shape"></i>
      <i class="button shape"></i>
      <i class="button shape"></i>
    </div>
  `,
  styleUrl: './featured-job.css',
  styles: `
    .round {
      width: 104px;
      height: 104px;
    }

    .tag {
      width: 7.5em;
    }

    h2 .short {
      width: 55%;
    }

    .facts {
      width: 24em;
      margin-top: 5px;
      font-size: 1.0625rem;
      line-height: 1.45;

      + .facts {
        width: 50%;
        margin-top: 2px;
      }
    }

    /* Two lines with the room of the four that a reason can have. */
    .reason {
      min-height: 4lh;

      .short {
        width: 70%;
      }
    }

    .button {
      width: 11rem;

      &:first-child {
        width: 16.5rem;
      }
    }
  `,
})
export class FeaturedJobSkeleton {}
