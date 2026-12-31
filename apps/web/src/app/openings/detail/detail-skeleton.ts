import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Skeleton } from '../../shared/skeleton';
import { TechnologyText } from '../../shared/technology-text';
import type { Job } from '../domain/opening';
import { ScoreRing } from '../score-ring';
import { ScoreBarSkeleton } from './score-bar-skeleton';

/**
 * The shape of the analysis of a job, in the same boxes. What the list already
 * said of the job is not covered.
 */
@Component({
  selector: 'app-detail-skeleton',
  hostDirectives: [Skeleton],
  imports: [ScoreBarSkeleton, ScoreRing, TechnologyText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './detail-skeleton.html',
  styleUrls: ['./opening-detail.css', './detail-skeleton.css'],
})
export class DetailSkeleton {
  /** Null when nothing is known of it. */
  readonly job = input<Job | null>(null);
}
