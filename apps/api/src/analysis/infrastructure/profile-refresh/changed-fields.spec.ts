import { describe, expect, it } from 'vitest';
import { changedFields } from './changed-fields.js';

describe('changedFields', () => {
  it('finds nothing in equal contents, whatever the order of their keys', () => {
    expect(
      changedFields({ a: 1, b: [{ c: ['x'] }] }, { b: [{ c: ['x'] }], a: 1 }),
    ).toEqual([]);
  });

  it('names what changes, is added and is removed, and never the texts', () => {
    const before = {
      headline: 'hunter2',
      phone: 'hunter2',
      experience: [
        { role: 'Dev', bullets: ['a'] },
        { role: 'Dev', bullets: ['a', 'b'] },
      ],
    };
    const after = {
      headline: 'hunter3',
      experience: [
        { role: 'Dev', bullets: ['a'] },
        { role: 'Dev', bullets: ['a', 'hunter2'] },
      ],
      lang: 'es',
    };
    expect(changedFields(before, after)).toEqual([
      { kind: 'changed', field: 'headline' },
      { kind: 'changed', field: 'experience[1].bullets' },
      { kind: 'added', field: 'lang' },
      { kind: 'removed', field: 'phone' },
    ]);
  });

  it('names a whole item that is added or removed', () => {
    const one = { cases: [{ name: 'A', decisions: [] }] };
    const two = {
      cases: [{ name: 'A', decisions: [{ why: 'x' }] }, { name: 'B' }],
    };
    expect(changedFields(one, two)).toEqual([
      { kind: 'added', field: 'cases[0].decisions[0]' },
      { kind: 'added', field: 'cases[1]' },
    ]);
    expect(changedFields(two, one)).toEqual([
      { kind: 'removed', field: 'cases[0].decisions[0]' },
      { kind: 'removed', field: 'cases[1]' },
    ]);
  });

  it('tells null from a text and an empty list from a full one', () => {
    expect(
      changedFields(
        { testing: null, planned: [] },
        { testing: 'x', planned: ['Redis'] },
      ),
    ).toEqual([
      { kind: 'changed', field: 'testing' },
      { kind: 'changed', field: 'planned' },
    ]);
  });
});
