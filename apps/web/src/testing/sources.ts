import type { Source, SourceRun } from '../app/sources/domain/source';

// Everything here is invented: the repository is public.

export function aRun(changes: Partial<SourceRun> = {}): SourceRun {
  return {
    status: 'ok',
    finishedAt: '2026-12-26T19:00:04.000Z',
    found: 12,
    added: 1,
    ...changes,
  };
}

export function aSource(changes: Partial<Source> = {}): Source {
  return {
    id: 'inventada',
    name: 'empleos.example',
    country: 'BO',
    enabled: true,
    lastRun: aRun(),
    failingSince: null,
    isRunning: false,
    nextRunAt: '2026-12-26T23:00:00.000Z',
    ...changes,
  };
}
