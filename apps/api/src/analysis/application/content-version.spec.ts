import { expect, it } from 'vitest';
import { InMemoryOpenings } from '../../../test/support/in-memory-openings.js';
import { groupSameJobs } from '../../openings/application/same-job.js';
import { RegisterOpeningsUseCase } from '../../openings/application/use-cases/register-openings.use-case.js';
import { contentVersionOf } from './content-version.js';

const POSTED = new Date('2026-03-01T12:00:00Z');

/** What is stored of a job of two sources after reading it with these dates. */
async function readWith(...dates: (Date | null)[]) {
  const repository = new InMemoryOpenings();
  const registerOpenings = new RegisterOpeningsUseCase(repository);
  for (const postedAt of dates) {
    for (const sourceId of ['source:a', 'source:b']) {
      const opening = {
        externalId: '1',
        title: 'DESARROLLADOR DE SOFTWARE',
        company: 'Empresa Inventada',
        location: 'COCHABAMBA',
        country: 'BO',
        remote: false,
        description: 'Texto inventado.',
        postedAt,
        closesAt: null,
        url: 'https://example.com/1',
      };
      await registerOpenings.execute({
        sourceId,
        openings: [opening],
        now: new Date('2026-03-10T11:00:00Z'),
      });
    }
  }
  return repository.all();
}

it('is the same, and so is the job, when only the date starts to be known', async () => {
  const [undated, dated] = [await readWith(null), await readWith(null, POSTED)];
  expect(undated.map(({ postedAt }) => postedAt)).toEqual([null, null]);
  expect(dated.map(({ postedAt }) => postedAt)).toEqual([POSTED, POSTED]);
  expect(dated.map(contentVersionOf)).toEqual(undated.map(contentVersionOf));
  expect(groupSameJobs(undated)).toHaveLength(1);
  expect(groupSameJobs(dated)).toHaveLength(1);
});

it('is the one of before, and so is the job, with who is accepted', async () => {
  const [before] = await readWith(POSTED);
  // Stored with the analyses: another one would ask the AI again for all.
  expect(contentVersionOf(before!)).toBe(
    '032d770aaa190bc881d6464fbc85ba11d59d81efe277a08689afd1227bf87eb6',
  );
  const now = { ...before!, acceptedFrom: ['BO'] };
  expect(contentVersionOf(now)).toBe(contentVersionOf(before!));
  expect(groupSameJobs([now, { ...before!, sourceId: 'source:c' }])).toEqual([
    [now, { ...before!, sourceId: 'source:c' }],
  ]);
});
