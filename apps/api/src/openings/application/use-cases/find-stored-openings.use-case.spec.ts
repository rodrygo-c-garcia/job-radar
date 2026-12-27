import { expect, it } from 'vitest';
import { InMemoryOpenings } from '../../../../test/support/in-memory-openings.js';
import type { PublishedOpening } from '../../domain/opening.js';
import { FindStoredOpeningsUseCase } from './find-stored-openings.use-case.js';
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
    sourceUpdatedAt: new Date('2026-03-02T12:00:00Z'),
  };
}

it('gives every stored opening of that source, open or closed', async () => {
  const repository = new InMemoryOpenings();
  const registerOpenings = new RegisterOpeningsUseCase(repository);
  const register = (sourceId: string, ids: string[], now: Date) =>
    registerOpenings.execute({ sourceId, openings: ids.map(publish), now });
  await register('source:a', ['1', '2'], FIRST);
  await register('source:a', ['1'], SECOND);
  await register('source:b', ['3'], FIRST);

  const stored = await new FindStoredOpeningsUseCase(repository).execute(
    'source:a',
  );
  expect(stored).toMatchObject([
    { ...publish('1'), closedAt: null },
    { ...publish('2'), closedAt: SECOND },
  ]);
});
