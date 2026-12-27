import { describe, expect, it } from 'vitest';
import {
  COLLECTION_SCHEDULE,
  isDue,
  lastScheduledTime,
  nextScheduledTime,
} from './collection-schedule.js';
import type { RunStatus } from './source-run.js';

/** A moment of 2026, with the clock of La Paz. */
const at = (time: string, day = '03-10') =>
  new Date(`2026-${day}T${time}-04:00`);

describe('COLLECTION_SCHEDULE', () => {
  it('has the four times of the day, in Bolivia, and the attempts', () => {
    expect(COLLECTION_SCHEDULE).toEqual({
      timeZone: 'America/La_Paz',
      hours: [7, 11, 15, 19],
      maxAttempts: 3,
    });
  });
});

describe('lastScheduledTime', () => {
  it.each([
    ['exactly at a time', at('07:00:00'), at('07:00:00')],
    ['just before the next one', at('10:59:59.999'), at('07:00:00')],
    ['exactly at the second time', at('11:00:00'), at('11:00:00')],
    ['between two times', at('13:21:43.210'), at('11:00:00')],
    ['exactly at the third time', at('15:00:00'), at('15:00:00')],
    ['just after the last one', at('19:00:00.001'), at('19:00:00')],
    ['just before midnight', at('23:59:59.999'), at('19:00:00')],
    ['at midnight', at('00:00:00'), at('19:00:00', '03-09')],
    ['just before the first one', at('06:59:59.999'), at('19:00:00', '03-09')],
    [
      'on the first day of a month',
      at('03:00:00', '03-01'),
      at('19:00:00', '02-28'),
    ],
  ])('%s', (_, now, expected) => {
    expect(lastScheduledTime(now)).toEqual(expected);
  });
});

describe('nextScheduledTime', () => {
  it.each([
    ['just before a time', at('06:59:59.999'), at('07:00:00')],
    ['exactly at a time', at('07:00:00'), at('11:00:00')],
    ['between two times', at('13:21:43.210'), at('15:00:00')],
    ['after the last one', at('19:00:00.001'), at('07:00:00', '03-11')],
    ['at midnight', at('00:00:00'), at('07:00:00')],
    [
      'on the last night of a month',
      at('22:00:00', '02-28'),
      at('07:00:00', '03-01'),
    ],
  ])('%s', (_, now, expected) => {
    expect(nextScheduledTime(now)).toEqual(expected);
  });
});

describe('isDue', () => {
  it.each<[string, RunStatus[], boolean]>([
    ['there is no run', [], true],
    ['the only run failed', ['failed'], true],
    ['two runs failed', ['failed', 'failed'], true],
    ['three runs failed', ['failed', 'failed', 'failed'], false],
    ['more than three runs failed', Array(4).fill('failed'), false],
    ['a run was ok', ['ok'], false],
    ['a run was empty', ['empty'], false],
    ['a run was ok after a failure', ['failed', 'ok'], false],
    ['a run was empty after a failure', ['failed', 'empty'], false],
    ['a run failed after an ok one', ['ok', 'failed'], false],
  ])('when %s since the scheduled time', (_, statuses, expected) => {
    expect(isDue(statuses)).toBe(expected);
  });
});
