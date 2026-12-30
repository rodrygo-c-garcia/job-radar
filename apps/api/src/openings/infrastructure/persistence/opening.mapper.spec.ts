import { describe, expect, it } from 'vitest';
import type { Opening } from '../../domain/opening.js';
import { toListedOpening, toOpening, toRow } from './opening.mapper.js';

const POSTED = new Date('2026-03-01T12:00:00Z');
const SEEN = new Date('2026-03-10T11:00:00Z');

const opening: Opening = {
  sourceId: 'source:a',
  externalId: '1',
  title: 'DESARROLLADOR DE SOFTWARE',
  company: 'Empresa Inventada',
  location: 'COCHABAMBA',
  country: 'BO',
  remote: false,
  description: 'Texto inventado.',
  postedAt: POSTED,
  closesAt: null,
  url: 'https://example.com/1',
  topic: 'development',
  acceptedPlace: true,
  firstSeenAt: SEEN,
  closedAt: null,
};

it('keeps who is accepted, or that the source does not say it', () => {
  expect(toRow(opening).acceptedFrom).toBeNull();
  expect(toOpening({ id: 1, ...toRow(opening) }).acceptedFrom).toBeUndefined();

  const row = toRow({ ...opening, acceptedFrom: ['CL', 'PE'] });
  const expected = { acceptedFrom: ['CL', 'PE'] };
  expect(row).toMatchObject(expected);
  expect(toOpening({ id: 1, ...row })).toMatchObject(expected);
  expect(toListedOpening({ id: 1, ...row })).toMatchObject(expected);
});

describe('the publication date of a row', () => {
  it('is the one of the source', () => {
    const row = toRow(opening);
    expect(row).toMatchObject({ postedAt: POSTED, hasPostedAt: true });
    expect(toOpening({ id: 1, ...row })).toEqual(opening);
    expect(toListedOpening({ id: 1, ...row }).postedAt).toEqual(POSTED);
  });

  it('is the day it was found to order and filter, but is never read as real', () => {
    const undated = { ...opening, postedAt: null };
    const row = toRow(undated);
    expect(row).toMatchObject({ postedAt: SEEN, hasPostedAt: false });
    expect(toOpening({ id: 1, ...row })).toEqual(undated);
    expect(toListedOpening({ id: 1, ...row }).postedAt).toBeNull();
  });
});
