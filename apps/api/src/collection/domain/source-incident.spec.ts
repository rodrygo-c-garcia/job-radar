import { describe, expect, it } from 'vitest';
import { findIncident, type PastRun } from './source-incident.js';
import type { RunStatus } from './source-run.js';

/**
 * Runs of 10 March 2026 in La Paz, as `07:00 ok` or `07:00 ok by hand`. Their
 * ids start at 1.
 */
function runs(...texts: string[]): PastRun[] {
  return texts.map((text, index) => {
    const [time, status, by] = text.split(' ') as [string, RunStatus, 'by'?];
    return {
      id: index + 1,
      startedAt: new Date(`2026-03-10T${time}:00-04:00`),
      status,
      isManual: by !== undefined,
    };
  });
}

const at = (time: string) => new Date(`2026-03-10T${time}:00-04:00`);
const problemOf = (...texts: string[]) =>
  findIncident(runs(...texts))?.problem ?? null;

describe('findIncident', () => {
  it('finds none without runs, or when the last one is ok', () => {
    expect(findIncident([])).toBeNull();
    expect(problemOf('07:00 ok')).toBeNull();
    expect(problemOf('07:00 empty', '11:00 ok')).toBeNull();
  });

  it('starts at the first empty run', () => {
    expect(findIncident(runs('07:00 ok', '11:00 empty'))).toEqual({
      id: 2,
      startedAt: at('11:00'),
      problem: 'empty',
    });
  });

  it('needs the three failed attempts of one scheduled time', () => {
    const attempts = ['07:00 ok', '11:00 failed', '11:05 failed'];
    expect(problemOf(...attempts)).toBeNull();
    expect(findIncident(runs(...attempts, '11:10 failed'))).toEqual({
      id: 2,
      startedAt: at('11:00'),
      problem: 'failed',
    });
  });

  it('does not add up the failures of different scheduled times', () => {
    const mixed = ['10:50 failed', '10:55 failed', '11:00 failed'];
    expect(problemOf(...mixed, '11:05 failed')).toBeNull();
    expect(problemOf(...mixed, '11:05 failed', '11:10 failed')).toBe('failed');
  });

  it('does not count the failures before an ok run', () => {
    const recovered = ['11:00 failed', '11:05 failed', '11:06 ok'];
    expect(problemOf(...recovered, '11:10 failed')).toBeNull();
  });

  it('includes a source that never worked', () => {
    const attempts = ['07:00 failed', '07:05 failed', '07:10 failed'];
    expect(findIncident(runs(...attempts))).toMatchObject({ id: 1 });
  });

  it('is the same one while it lasts, since its first run', () => {
    const lasting = ['07:00 ok', '11:00 failed', '15:00 empty'];
    const incident = { id: 2, startedAt: at('11:00'), problem: 'empty' };
    expect(findIncident(runs(...lasting))).toEqual(incident);
    expect(findIncident(runs(...lasting, '19:00 failed'))).toEqual(incident);
    expect(findIncident(runs(...lasting, '19:00 empty'))).toEqual(incident);
  });

  it('is another one after an ok run', () => {
    const again = ['07:00 empty', '11:00 ok', '15:00 empty'];
    expect(findIncident(runs(...again))).toMatchObject({ id: 3 });
  });

  it('tells the latest problem when there were both', () => {
    const failures = ['11:00 failed', '11:05 failed', '11:10 failed'];
    expect(problemOf(...failures, '15:00 empty')).toBe('empty');
    expect(problemOf('07:00 empty', ...failures)).toBe('failed');
    expect(problemOf('07:00 empty', '11:00 failed')).toBe('empty');
  });

  it('does not start, date nor worsen with the reads by hand that go wrong', () => {
    expect(problemOf('07:00 ok', '08:00 empty by hand')).toBeNull();
    expect(
      problemOf(
        '07:00 ok',
        '11:00 failed',
        '11:05 failed',
        '11:20 failed by hand',
      ),
    ).toBeNull();
    expect(
      findIncident(
        runs('07:00 ok', '08:00 empty by hand', '11:00 empty', '12:00 failed'),
      ),
    ).toEqual({ id: 3, startedAt: at('11:00'), problem: 'empty' });
  });

  it('ends with a good read by hand', () => {
    expect(problemOf('07:00 empty', '08:00 ok by hand')).toBeNull();
  });

  it('leaves out what happened before the source was turned on', () => {
    const history = runs('07:00 ok', '11:00 empty', '15:00 empty');
    expect(findIncident(history, at('15:01'))).toBeNull();
    expect(findIncident(history, at('15:00'))).toMatchObject({ id: 3 });
    expect(findIncident(history, at('06:00'))).toMatchObject({ id: 2 });
    const failures = ['11:00 failed', '11:05 failed', '11:10 failed'];
    expect(findIncident(runs(...failures), at('11:05'))).toBeNull();
  });
});
