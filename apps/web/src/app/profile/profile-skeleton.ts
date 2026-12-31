import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Skeleton } from '../shared/skeleton';
import { ProjectCardSkeleton } from './project-card-skeleton';

/** The shape of the profile, in the same boxes of its page. */
@Component({
  selector: 'app-profile-skeleton',
  hostDirectives: [Skeleton],
  imports: [ProjectCardSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile-skeleton.html',
  styleUrls: ['./profile-page.css', './profile-skeleton.css'],
})
export class ProfileSkeleton {
  /** As many technologies as a complete profile has, more or less. */
  protected readonly mainSkills = places(18);
  protected readonly lists = [places(9), places(9), places(2)];
  protected readonly unsure = places(9);
}

function places(count: number): number[] {
  return Array.from({ length: count }, (_, place) => place);
}
