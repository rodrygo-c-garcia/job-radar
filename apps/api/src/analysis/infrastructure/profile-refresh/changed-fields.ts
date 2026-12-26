import { isDeepStrictEqual } from 'node:util';

export interface FieldChange {
  kind: 'added' | 'removed' | 'changed';
  /** As experience[1].bullets. */
  field: string;
}

/**
 * The fields that are different, without their values: they are personal. A list
 * of texts is one field, and a list of objects is compared by position.
 */
export function changedFields(
  before: unknown,
  after: unknown,
  field = '',
): FieldChange[] {
  if (isDeepStrictEqual(before, after)) return [];
  if (before === undefined) return [{ kind: 'added', field }];
  if (after === undefined) return [{ kind: 'removed', field }];
  if (isObject(before) && isObject(after)) {
    const names = new Set([...Object.keys(after), ...Object.keys(before)]);
    return [...names].flatMap((name) =>
      changedFields(
        before[name],
        after[name],
        field ? `${field}.${name}` : name,
      ),
    );
  }
  if (isObjectList(before) && isObjectList(after)) {
    const length = Math.max(before.length, after.length);
    return Array.from({ length }, (_, index) =>
      changedFields(before[index], after[index], `${field}[${index}]`),
    ).flat();
  }
  return [{ kind: 'changed', field }];
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isObjectList(value: unknown): value is Record<string, unknown>[] {
  return Array.isArray(value) && value.every(isObject);
}
