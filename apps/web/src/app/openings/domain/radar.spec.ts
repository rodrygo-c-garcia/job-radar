import { describe, expect, it } from 'vitest';
import { aJob } from '../../../testing/openings';
import { RADAR } from '../../shared/domain/radar';
import { radarDots } from './radar';

const now = new Date('2026-12-26T19:00:00.000Z');

describe('radarDots', () => {
  it('has the open analyzed openings, whatever their mark', () => {
    const dots = radarDots(
      [
        aJob(1, 90),
        aJob(2, 60, {}, { status: 'discarded' }),
        aJob(3, null),
        aJob(4, 90, { status: 'closed' }),
      ],
      now,
    );
    expect(dots.map(({ isBest }) => isBest)).toEqual([true, false]);
  });

  it('puts a better score nearer to the center', () => {
    const scores = [100, 95, 60, 45, 45, 0];
    const dots = radarDots(
      scores.map((score, id) => aJob(id, score)),
      now,
    );
    // The radar is wider than tall, so its distances are of an ellipse.
    const distances = dots.map(({ x, y }) =>
      Math.round(Math.hypot(x / RADAR.width, y / RADAR.height) * 1000),
    );
    expect(distances).toEqual(distances.toSorted((a, b) => a - b));
    expect(new Set(distances).size).toBe(5);
  });

  it('keeps every dot inside', () => {
    const dots = radarDots(
      Array.from({ length: 60 }, (_, id) => aJob(id, 0)),
      now,
    );
    expect(dots).toHaveLength(60);
    for (const { x, y } of dots) {
      expect(Math.abs(x)).toBeLessThan(RADAR.width / 2);
      expect(Math.abs(y)).toBeLessThan(RADAR.height / 2);
    }
  });
});
