import { expect, it } from 'vitest';
import type { StoredOpening } from '../application/ports/opening-reader.port.js';
import { toDetail, toItem } from './opening-response.js';

const opening: StoredOpening = {
  id: 1,
  sourceId: 'source:a',
  externalId: '1',
  title: 'DESARROLLADOR DE SOFTWARE',
  company: 'Empresa Inventada',
  description: 'Texto inventado.',
  location: 'Montero',
  country: 'BO',
  remote: false,
  url: 'https://example.com/1',
  postedAt: new Date('2026-03-01T12:00:00Z'),
  closesAt: null,
  topic: 'development',
  acceptedPlace: true,
  firstSeenAt: new Date('2026-03-10T11:00:00Z'),
  closedAt: null,
};
const mark = { status: 'new', reason: null, changedAt: null } as const;

it('says the main city of a town, in the list and in the detail', () => {
  const expected = { location: 'Montero', acceptedCities: ['Santa Cruz'] };
  expect(toItem(opening, mark, [])).toMatchObject(expected);
  expect(toDetail(opening, mark, [])).toMatchObject(expected);
});

it('says none for a remote job of another place', () => {
  expect(
    toItem({ ...opening, location: 'La Paz', remote: true }, mark, []),
  ).toMatchObject({ acceptedPlace: true, acceptedCities: [] });
});

it('says none for a city of another country with the same name', () => {
  const abroad = { ...opening, location: 'Santa Cruz, Chile' };
  expect(toItem(abroad, mark, [])).toMatchObject({ acceptedCities: [] });
  expect(toDetail(abroad, mark, [])).toMatchObject({ acceptedCities: [] });
});

it('says that the publication date is not known, and when it was found', () => {
  const undated = { ...opening, postedAt: null };
  const expected = { postedAt: null, firstSeenAt: '2026-03-10T11:00:00.000Z' };
  expect(toItem(undated, mark, [])).toMatchObject(expected);
  expect(toDetail(undated, mark, [])).toMatchObject(expected);
});

it('says when each other posting of the job was published, if it is known', () => {
  const twin = (openingId: number, postedAt: Date | null) => ({
    openingId,
    sourceId: 'source:b',
    url: `https://example.com/${openingId}`,
    postedAt,
  });
  const twins = [twin(2, new Date('2026-02-01T12:00:00Z')), twin(3, null)];
  const sameJob = [
    { ...twins[0], postedAt: '2026-02-01T12:00:00.000Z' },
    twins[1],
  ];
  expect(toItem(opening, mark, twins).sameJob).toStrictEqual(sameJob);
  expect(toDetail(opening, mark, twins).sameJob).toStrictEqual(sameJob);
  // Its own is the one of its site, although another one is older.
  expect(toItem(opening, mark, twins).postedAt).toBe(
    '2026-03-01T12:00:00.000Z',
  );
});

it.each([
  [{}, { country: 'BO', countries: ['BO'], region: null }],
  [
    { country: 'MX', location: 'Mexico / Remote', remote: true },
    { country: 'MX', countries: ['MX'], region: null },
  ],
  [
    { country: 'CL', remote: true, location: '', acceptedFrom: ['PE', 'CL'] },
    { country: 'CL', countries: ['CL', 'PE'], region: 'latam' },
  ],
  [
    { country: 'CL', remote: true, location: '', acceptedFrom: ['latam'] },
    { country: 'CL', countries: ['CL'], region: 'latam' },
  ],
  [
    { country: 'US', remote: true, location: '', acceptedFrom: ['US', 'CA'] },
    { country: 'US', countries: ['CA', 'US'], region: null },
  ],
  // The one of the job, and a city of the one of its company is not his.
  [
    {
      country: 'CL',
      remote: true,
      location: 'Santa Cruz',
      acceptedFrom: ['BO'],
    },
    { country: 'BO', countries: ['BO'], region: null, acceptedCities: [] },
  ],
])('says of %j its countries and its region %j', (changes, expected) => {
  const job = { ...opening, ...changes };
  expect(toItem(job, mark, [])).toMatchObject(expected);
  expect(toDetail(job, mark, [])).toMatchObject(expected);
});

it.each([
  [undefined, 'unknown'],
  [['latam'], 'yes'],
  [['CL', 'BO'], 'yes'],
  [['CL'], 'no'],
])(
  'says whether its source, with %j, accepts Bolivia: %s',
  (acceptedFrom, acceptsBolivia) => {
    const job = { ...opening, acceptedFrom };
    expect(toItem(job, mark, [])).toMatchObject({ acceptsBolivia });
    expect(toDetail(job, mark, [])).toMatchObject({ acceptsBolivia });
  },
);
