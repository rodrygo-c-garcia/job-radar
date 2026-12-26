import { describe, expect, it } from 'vitest';
import {
  countsForSchedule,
  findIncidentChange,
  isFirstOkRun,
  type RunStatus,
  statusOfRead,
} from './source-run.js';

describe('statusOfRead', () => {
  it.each<[string, RunStatus[]]>([
    ['without earlier runs', []],
    ['after a good run', ['ok']],
    ['during an incident', ['ok', 'empty', 'failed']],
  ])('is ok when the source has openings, %s', (_, earlier) => {
    expect(statusOfRead({ found: 1, open: 5 }, earlier)).toBe('ok');
    expect(statusOfRead({ found: 1, open: 0 }, earlier)).toBe('ok');
  });

  it('is ok when there are no openings and none is stored as open', () => {
    expect(statusOfRead({ found: 0, open: 0 }, [])).toBe('ok');
    expect(statusOfRead({ found: 0, open: 0 }, ['ok'])).toBe('ok');
  });

  describe('when there are no openings and some are stored as open', () => {
    const suddenZero = { found: 0, open: 1 };

    it.each<[string, RunStatus[]]>([
      ['first', ['ok']],
      ['second', ['ok', 'empty']],
      ['third', ['ok', 'empty', 'empty']],
    ])('is empty the %s time in a row', (_, earlier) => {
      expect(statusOfRead(suddenZero, earlier)).toBe('empty');
    });

    it('is ok the fourth time in a row', () => {
      const earlier: RunStatus[] = ['ok', 'empty', 'empty', 'empty'];
      expect(statusOfRead(suddenZero, earlier)).toBe('ok');
    });

    it('does not count a failed run, nor starts again after it', () => {
      const third: RunStatus[] = ['ok', 'empty', 'failed', 'empty', 'failed'];
      expect(statusOfRead(suddenZero, third)).toBe('empty');
      expect(statusOfRead(suddenZero, [...third, 'empty'])).toBe('ok');
    });

    it('starts to count again after an ok run', () => {
      const earlier: RunStatus[] = ['empty', 'empty', 'empty', 'ok'];
      expect(statusOfRead(suddenZero, earlier)).toBe('empty');
    });
  });
});

describe('a read by hand', () => {
  it('counts for the schedule only when it is ok', () => {
    const counts = (status: RunStatus, isManual: boolean) =>
      countsForSchedule({ status, isManual });
    const all: RunStatus[] = ['ok', 'failed', 'empty'];
    expect(all.map((status) => counts(status, false))).toEqual([
      true,
      true,
      true,
    ]);
    expect(all.map((status) => counts(status, true))).toEqual([
      true,
      false,
      false,
    ]);
  });

  it('never believes a sudden zero', () => {
    const earlier: RunStatus[] = ['ok', 'empty', 'empty', 'empty'];
    const read = { found: 0, open: 1, isManual: true };
    expect(statusOfRead(read, earlier)).toBe('empty');
    expect(statusOfRead({ ...read, open: 0 }, earlier)).toBe('ok');
    expect(statusOfRead({ ...read, found: 1 }, earlier)).toBe('ok');
  });
});

describe('isFirstOkRun', () => {
  it('is true for an ok run when no earlier one was ok', () => {
    expect(isFirstOkRun('ok', [])).toBe(true);
    expect(isFirstOkRun('ok', ['failed', 'failed'])).toBe(true);
  });

  it('is false when an earlier run was ok', () => {
    expect(isFirstOkRun('ok', ['ok'])).toBe(false);
    expect(isFirstOkRun('ok', ['ok', 'failed'])).toBe(false);
  });

  it.each<RunStatus>(['failed', 'empty'])('is false for a %s run', (status) => {
    expect(isFirstOkRun(status, [])).toBe(false);
  });
});

describe('findIncidentChange', () => {
  describe.each<RunStatus>(['failed', 'empty'])('for a %s run', (status) => {
    it('says that the incident starts after an ok run or no run', () => {
      expect(findIncidentChange(status, ['ok'])).toBe('started');
      expect(findIncidentChange(status, [])).toBe('started');
    });

    it.each<RunStatus>(['failed', 'empty'])(
      'says nothing after a %s one: the incident goes on',
      (previous) => {
        expect(findIncidentChange(status, ['ok', previous])).toBeNull();
        expect(findIncidentChange(status, [previous])).toBeNull();
      },
    );
  });

  describe('for an ok run', () => {
    it.each<RunStatus>(['failed', 'empty'])(
      'says that the incident ends after a %s one',
      (previous) => {
        expect(findIncidentChange('ok', ['ok', previous])).toBe('ended');
        expect(findIncidentChange('ok', [previous])).toBe('ended');
      },
    );

    it('says nothing after an ok run or no run', () => {
      expect(findIncidentChange('ok', ['ok'])).toBeNull();
      expect(findIncidentChange('ok', [])).toBeNull();
    });
  });
});
