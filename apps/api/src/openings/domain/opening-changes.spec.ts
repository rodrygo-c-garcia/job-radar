import { describe, expect, it } from 'vitest';
import { findOpeningChanges } from './opening-changes.js';
import type { Opening, PublishedOpening } from './opening.js';

const YESTERDAY = new Date('2026-03-09T11:00:00Z');
const NOW = new Date('2026-03-10T11:00:00Z');
const TOMORROW = new Date('2026-03-11T11:00:00Z');

const published: PublishedOpening = {
  externalId: '101',
  title: 'DESARROLLADOR DE SOFTWARE',
  company: 'Empresa Inventada',
  location: 'SANTA CRUZ DE LA SIERRA',
  country: 'BO',
  remote: false,
  description: 'Texto inventado.',
  postedAt: new Date('2026-03-01T12:00:00Z'),
  closesAt: null,
  url: 'https://example.com/101',
};

const stored: Opening = {
  ...published,
  sourceId: 'source:a',
  topic: 'development',
  acceptedPlace: true,
  firstSeenAt: YESTERDAY,
  closedAt: null,
};

const none = { added: [], updated: [], closed: [], reopened: [] };

function changes(before: Opening[], read: PublishedOpening[]) {
  return findOpeningChanges({
    sourceId: 'source:a',
    stored: before,
    read,
    now: NOW,
  });
}

describe('findOpeningChanges', () => {
  describe('an opening seen for the first time', () => {
    it('is new, with its topic, its place result and the time', () => {
      expect(changes([], [published])).toEqual({
        ...none,
        added: [{ ...stored, firstSeenAt: NOW }],
      });
    });

    it('is kept when neither its topic nor its place matches', () => {
      const other = { ...published, title: 'CAJERO', location: 'LA PAZ' };
      expect(changes([], [other]).added).toEqual([
        {
          ...stored,
          ...other,
          topic: 'other',
          acceptedPlace: false,
          firstSeenAt: NOW,
        },
      ]);
    });

    it('is new but closed when its closing date has passed', () => {
      const expired = { ...published, closesAt: YESTERDAY };
      expect(changes([], [expired])).toEqual({
        ...none,
        added: [
          { ...stored, closesAt: YESTERDAY, firstSeenAt: NOW, closedAt: NOW },
        ],
      });
    });

    it('is new once when the read repeats it, with its last data', () => {
      const last = { ...published, company: 'Otra Empresa' };
      expect(changes([], [published, last])).toEqual({
        ...none,
        added: [{ ...stored, company: 'Otra Empresa', firstSeenAt: NOW }],
      });
    });
  });

  describe('an opening seen again', () => {
    it('gets its published data, topic and place refreshed', () => {
      const edited: PublishedOpening = {
        externalId: '101',
        title: 'CAJERO',
        company: 'Otra Empresa',
        location: 'LA PAZ',
        country: 'BO',
        remote: false,
        description: 'Otro texto.',
        postedAt: YESTERDAY,
        closesAt: TOMORROW,
        url: 'https://example.com/otra',
      };
      expect(changes([stored], [edited])).toEqual({
        ...none,
        updated: [
          { ...stored, ...edited, topic: 'other', acceptedPlace: false },
        ],
      });
    });

    it('is updated once when the read repeats it', () => {
      expect(changes([stored], [published, published])).toEqual({
        ...none,
        updated: [stored],
      });
    });

    it('is open again, and not new, after being closed', () => {
      const closed = { ...stored, closedAt: YESTERDAY };
      expect(changes([closed], [published])).toEqual({
        ...none,
        reopened: [stored],
      });
    });

    it('is open again when its closing date was extended', () => {
      const closed = {
        ...stored,
        closesAt: YESTERDAY,
        closedAt: YESTERDAY,
      };
      const extended = { ...published, closesAt: TOMORROW };
      expect(changes([closed], [extended])).toEqual({
        ...none,
        reopened: [{ ...stored, closesAt: TOMORROW }],
      });
    });

    it('uses the last closing date when the read repeats it', () => {
      const expired = { ...published, closesAt: YESTERDAY };
      const extended = { ...published, closesAt: TOMORROW };
      expect(changes([stored], [expired, extended])).toEqual({
        ...none,
        updated: [{ ...stored, closesAt: TOMORROW }],
      });
      expect(changes([stored], [extended, expired])).toEqual({
        ...none,
        closed: [{ ...stored, closesAt: YESTERDAY, closedAt: NOW }],
      });
    });
  });

  describe('who is accepted, when the source says it', () => {
    const ofChile = {
      ...published,
      location: '',
      country: 'CL',
      remote: true,
    };

    it('is kept, and decides whether the place is accepted', () => {
      const [yes] = changes(
        [],
        [{ ...ofChile, acceptedFrom: ['latam'] }],
      ).added;
      expect(yes).toMatchObject({
        country: 'CL',
        acceptedFrom: ['latam'],
        acceptedPlace: true,
      });
      const [no] = changes([], [{ ...ofChile, acceptedFrom: ['CL'] }]).added;
      expect(no).toMatchObject({ acceptedFrom: ['CL'], acceptedPlace: false });
    });

    it('keeps the country as published, which its city needs', () => {
      const acceptedFrom = ['BO'];
      const read = { ...ofChile, location: 'Santa Cruz', acceptedFrom };
      expect(changes([], [read]).added).toMatchObject([
        { country: 'CL', acceptedFrom, acceptedPlace: true },
      ]);
    });

    it('is forgotten when the source does not say it any more', () => {
      const before = changes([], [{ ...ofChile, acceptedFrom: ['CL'] }]).added;
      const [after] = changes(before, [ofChile]).updated;
      expect(after?.acceptedFrom).toBeUndefined();
      expect(after?.acceptedPlace).toBe(true);
    });
  });

  describe('the language, when its source needs it', () => {
    const inEnglish: PublishedOpening = {
      ...published,
      location: '',
      country: 'CL',
      remote: true,
      acceptedFrom: ['latam'],
      description: 'You will work with the team and own the platform with us.',
      language: 'unknown',
    };

    it('leaves out one in English, which is stored without its language', () => {
      const [opening] = changes([], [inEnglish]).added;
      expect(opening).toMatchObject({ acceptedPlace: false });
      expect(opening).not.toHaveProperty('language');
    });

    it('accepts it when it is in Spanish, of Bolivia or of another source', () => {
      const read = [
        {
          ...inEnglish,
          externalId: '1',
          description: 'Con el equipo y la red.',
        },
        { ...inEnglish, externalId: '2', acceptedFrom: ['BO'] },
        { ...inEnglish, externalId: '3', language: undefined },
      ];
      expect(
        changes([], read).added.map(({ acceptedPlace }) => acceptedPlace),
      ).toEqual([true, true, true]);
    });

    it('never accepts a place that is not', () => {
      const read = {
        ...inEnglish,
        acceptedFrom: ['CL'],
        description: 'Con el equipo y la red.',
      };
      expect(changes([], [read]).added).toMatchObject([
        { acceptedPlace: false },
      ]);
    });
  });

  it('does not accept a specialty that is not his, whatever its place', () => {
    const data = { ...published, title: 'Data Scientist' };
    const [opening] = changes([], [data]).added;
    expect(opening).toMatchObject({ topic: 'data', acceptedPlace: false });
    // One that was accepted before the rule is not any more.
    expect(changes([stored], [data]).updated).toMatchObject([
      { acceptedPlace: false },
    ]);
  });

  it('uses the category of the site for the topic, and does not store it', () => {
    const cloud = { ...published, title: 'Cloud Engineer' };
    expect(changes([], [cloud]).added).toMatchObject([{ topic: 'other' }]);
    const [opening] = changes([], [{ ...cloud, category: 'data' }]).added;
    expect(opening).toMatchObject({ topic: 'data' });
    expect(opening).not.toHaveProperty('category');
  });

  describe('the publication date', () => {
    const undated = { ...published, postedAt: null };
    const storedUndated = { ...stored, postedAt: null };

    it('is not known when the source does not say it', () => {
      expect(changes([], [undated])).toEqual({
        ...none,
        added: [{ ...storedUndated, firstSeenAt: NOW }],
      });
      expect(changes([storedUndated], [undated])).toEqual({
        ...none,
        updated: [storedUndated],
      });
    });

    it('is taken when the source starts to say it', () => {
      expect(changes([storedUndated], [published])).toEqual({
        ...none,
        updated: [stored],
      });
    });

    it('stays when a later read does not say it', () => {
      expect(changes([stored], [undated])).toEqual({
        ...none,
        updated: [stored],
      });
      const closed = { ...stored, closedAt: YESTERDAY };
      expect(changes([closed], [undated])).toEqual({
        ...none,
        reopened: [stored],
      });
    });
  });

  it('has always the same known date when only some reads say it', () => {
    const undated = { ...published, postedAt: null };
    let before = [stored];
    for (const read of [undated, published, undated, undated, published]) {
      const after = changes(before, [read]);
      expect(after).toEqual({ ...none, updated: [stored] });
      before = after.updated;
    }
  });

  describe('an opening missing from the read', () => {
    it('is closed with the time', () => {
      expect(changes([stored], [])).toEqual({
        ...none,
        closed: [{ ...stored, closedAt: NOW }],
      });
    });

    it('keeps its first closing time when it was already closed', () => {
      expect(changes([{ ...stored, closedAt: YESTERDAY }], [])).toEqual(none);
    });
  });

  describe('an opening still published after its closing date', () => {
    const expired = { ...published, closesAt: YESTERDAY };

    it('is closed with the time', () => {
      expect(changes([stored], [expired])).toEqual({
        ...none,
        closed: [{ ...stored, closesAt: YESTERDAY, closedAt: NOW }],
      });
    });

    it('stays closed with its first closing time', () => {
      const closed = { ...stored, closedAt: YESTERDAY };
      expect(changes([closed], [expired])).toEqual({
        ...none,
        updated: [{ ...closed, closesAt: YESTERDAY }],
      });
    });
  });

  it('keeps an opening open until its closing date has passed', () => {
    const lastMoment = { ...published, closesAt: NOW };
    expect(changes([stored], [lastMoment]).updated).toEqual([
      { ...stored, closesAt: NOW },
    ]);
  });
});
