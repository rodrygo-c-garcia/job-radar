import { ChangeDetectionStrategy, Component } from '@angular/core';

/** The shape of `ProjectCard`, in its same boxes. */
@Component({
  selector: 'app-project-card-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="top">
      <div class="logos">
        <i class="shape round"></i>
        <i class="shape round"></i>
        <i class="shape round"></i>
      </div>
      <i class="circle small shape"></i>
    </div>
    <h3><i class="shape line"></i></h3>
    <div class="state">
      <i class="shape line"></i>
      <i class="shape tag">&nbsp;</i>
    </div>
    <i class="shape line"></i>
    <i class="shape line"></i>
    <i class="shape line"></i>
    <p class="stack"><i class="shape line"></i></p>
  `,
  styleUrl: './project-card.css',
  styles: `
    .round {
      width: var(--sign-size);
      height: var(--sign-size);
    }

    h3 .line {
      width: 60%;
    }

    .state .line {
      width: 3em;
    }

    .tag {
      width: 8em;
    }

    .stack .line {
      width: 75%;
    }
  `,
})
export class ProjectCardSkeleton {}
