import { beforeEach, describe, expect, it } from 'vitest';
import { InMemoryOpenings } from '../../../../test/support/in-memory-openings.js';
import type { PublishedOpening } from '../../domain/opening.js';
import { RegisterOpeningsUseCase } from './register-openings.use-case.js';

const FIRST = new Date('2026-03-10T11:00:00Z');
const SECOND = new Date('2026-03-10T15:00:00Z');
const THIRD = new Date('2026-03-10T19:00:00Z');

function publish(externalId: string): PublishedOpening {
  return {
    externalId,
    title: 'DESARROLLADOR DE SOFTWARE',
    company: 'Empresa Inventada',
    location: 'COCHABAMBA',
    country: 'BO',
    remote: false,
    description: 'Texto inventado.',
    postedAt: new Date('2026-03-01T12:00:00Z'),
    closesAt: null,
    url: `https://example.com/${externalId}`,
  };
}

describe('RegisterOpeningsUseCase', () => {
  let repository: InMemoryOpenings;
  let registerOpenings: RegisterOpeningsUseCase;

  beforeEach(() => {
    repository = new InMemoryOpenings();
    registerOpenings = new RegisterOpeningsUseCase(repository);
  });

  function register(sourceId: string, ids: string[], now: Date) {
    const openings = ids.map(publish);
    return registerOpenings.execute({ sourceId, openings, now });
  }

  it('stores and returns the new openings', async () => {
    const result = await register('source:a', ['1', '2'], FIRST);

    expect(result).toEqual({
      added: ['1', '2'].map((id) => ({
        ...publish(id),
        sourceId: 'source:a',
        topic: 'development',
        acceptedPlace: true,
        firstSeenAt: FIRST,
        closedAt: null,
      })),
      updated: 0,
      closed: 0,
      reopened: 0,
    });
    expect(repository.all()).toEqual(result.added);
  });

  it('counts what changed since the last read', async () => {
    await register('source:a', ['1', '2', '3'], FIRST);

    const second = await register('source:a', ['1'], SECOND);
    expect(second).toEqual({ added: [], updated: 1, closed: 2, reopened: 0 });

    const third = await register('source:a', ['1', '2'], THIRD);
    expect(third).toEqual({ added: [], updated: 1, closed: 0, reopened: 1 });
    expect(
      repository
        .all()
        .map(({ externalId, closedAt }) => [externalId, closedAt]),
    ).toEqual([
      ['1', null],
      ['2', null],
      ['3', SECOND],
    ]);
  });

  it('changes only the openings of that source', async () => {
    const { added } = await register('source:a', ['1'], FIRST);

    const other = await register('source:b', ['1'], SECOND);
    expect(other.added).toHaveLength(1);
    await register('source:b', [], THIRD);

    expect(repository.ofSource('source:a')).toEqual(added);
  });
});
