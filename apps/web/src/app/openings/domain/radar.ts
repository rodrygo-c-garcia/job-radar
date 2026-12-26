import { hasClosed } from './dates';
import type { RadarDot } from '../../shared/domain/radar';
import type { Job } from './opening';

/** From the center to a score of 100 and to a score of 0, as in a circle. */
const NEAREST = 16;
const FARTHEST = 106;
/** It leaves the dots of similar scores apart from each other. */
const TURN = 2.4;

/** The open analyzed jobs, nearer to the center with a better score. */
export function radarDots(jobs: readonly Job[], now: Date): RadarDot[] {
  return jobs
    .filter(({ opening }) => !hasClosed(opening, now))
    .flatMap(({ match }) => match ?? [])
    .map(({ score, level }, index) => {
      const angle = index * TURN + 0.5;
      const distance = FARTHEST - (score / 100) * (FARTHEST - NEAREST);
      return {
        // An ellipse with the shape of the radar.
        x: Math.cos(angle) * distance * 1.4,
        y: Math.sin(angle) * distance * 0.7,
        isBest: level === 'apply',
      };
    });
}
