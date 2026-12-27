import { describe, expect, it } from 'vitest';
import { InMemoryOpenings } from '../../../../test/support/in-memory-openings.js';
import type { PublishedOpening } from '../../domain/opening.js';
import { CountOpenOpeningsUseCase } from './count-open-openings.use-case.js';
import { RegisterOpeningsUseCase } from './register-openings.use-case.js';

const FIRST = new Date('2026-03-10T11:00:00Z');
const SECOND = new Date('2026-03-10T15:00:00Z');

function publish(externalId: string): PublishedOpening {
  return {
    externalId,
    title: 'CAJERO',
    company: 'Empresa Inventada',
    location: 'LA PAZ',
    country: 'BO',
    remote: false,
    description: 'Texto inventado.',
    postedAt: new Date('2026-03-01T12:00:00Z'),
    closesAt: null,
    url: `https://example.com/${externalId}`,
  };
}

describe('CountOpenOpeningsUseCase', () => {
  it('counts the open openings of that source, whatever their topic', async () => {
    const repository = new InMemoryOpenings();
    const registerOpenings = new RegisterOpeningsUseCase(repository);
    const countOpenOpenings = new CountOpenOpeningsUseCase(repository);
    const register = (sourceId: string, ids: string[], now: Date) =>
      registerOpenings.execute({ sourceId, openings: ids.map(publish), now });

    expect(await countOpenOpenings.execute('source:a')).toBe(0);

    await register('source:a', ['1', '2', '3'], FIRST);
    await register('source:b', ['1'], FIRST);
    expect(await countOpenOpenings.execute('source:a')).toBe(3);

    await register('source:a', ['1', '2'], SECOND);
    expect(await countOpenOpenings.execute('source:a')).toBe(2);
  });
});
