import { describe, expect, it } from 'vitest';
import { latestChange, type MarkChange, markOf } from './opening-mark.js';

function change(status: MarkChange['status'], hour: number): MarkChange {
  return { status, reason: null, changedAt: new Date(Date.UTC(2026, 2, hour)) };
}

describe('latestChange', () => {
  it('is the most recent one, in any order', () => {
    const [old, recent] = [change('applied', 1), change('seen', 2)];
    expect(latestChange([old, recent])).toBe(recent);
    expect(latestChange([recent, old])).toBe(recent);
  });

  it('counts an undo as a change', () => {
    const undo = change('new', 2);
    expect(latestChange([change('applied', 1), undo])).toBe(undo);
  });

  it('is nothing without changes', () => {
    expect(latestChange([])).toBeUndefined();
  });
});

describe('markOf', () => {
  const untouched = { status: 'new', reason: null, changedAt: null };

  it('is new without a change, and exactly the same after an undo', () => {
    expect(markOf(undefined)).toEqual(untouched);
    expect(markOf(change('new', 1))).toEqual(untouched);
  });

  it('is the change in any other case', () => {
    const discarded = { ...change('discarded', 1), reason: 'Queda lejos' };
    expect(markOf(discarded)).toEqual(discarded);
  });
});
