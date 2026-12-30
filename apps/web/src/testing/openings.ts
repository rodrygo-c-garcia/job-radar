import type { Explanation } from '../app/openings/domain/explanation';
import type {
  Job,
  ListedOpening,
  MarkStatus,
  Match,
  Opening,
  Posting,
} from '../app/openings/domain/opening';

// Everything here is invented: the repository is public.

export function anOpening(changes: Partial<Opening> = {}): Opening {
  return {
    id: 1,
    title: 'Desarrollador Backend',
    company: 'Empresa Inventada',
    location: 'Santa Cruz',
    country: 'BO',
    countries: ['BO'],
    region: null,
    acceptsBolivia: 'unknown',
    remote: false,
    url: 'https://www.empleos.example/aviso/1',
    postedAt: '2026-12-01T15:00:00.000Z',
    firstSeenAt: '2026-12-02T15:00:00.000Z',
    closesAt: null,
    acceptedPlace: true,
    acceptedCities: ['Santa Cruz'],
    status: 'open',
    ...changes,
  };
}

/** Of another country, which is remote. */
export function abroad(
  countries: string[],
  changes: Partial<Opening> = {},
): Partial<Opening> {
  return {
    location: 'Santiago',
    country: countries[0] ?? '',
    countries,
    remote: true,
    acceptedCities: [],
    ...changes,
  };
}

/** For all the region, of a company of that country. */
export function forLatam(country: string): Partial<Opening> {
  return abroad([country], { location: 'LATAM', region: 'latam' });
}

/** That many days ago, for the pages, which use the time of now. */
export function daysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

/** A posting of a site, as the list of openings has it. */
export function aPosting(
  id: number,
  sourceId: string,
  changes: Partial<Opening> = {},
): ListedOpening {
  return { ...anOpening({ id, title: `Vacante ${id}`, ...changes }), sourceId };
}

/** The same job in another site, which does not say when it published it. */
export function aTwin(
  openingId: number,
  changes: Partial<Posting> = {},
): Posting {
  return {
    openingId,
    url: `https://otro.example/${openingId}`,
    postedAt: null,
    ...changes,
  };
}

export function aMatch(changes: Partial<Match> = {}): Match {
  const score = changes.score ?? 80;
  return {
    score,
    scoreBeforeBrakes: score,
    level: score >= 75 ? 'apply' : score >= 50 ? 'try' : 'low',
    reason: 'Usás casi todo lo que piden.',
    brakes: [],
    workplace: null,
    ...changes,
  };
}

/** A job with its score, or without analysis when the score is null. */
export function aJob(
  id: number,
  score: number | null,
  opening: Partial<Opening> = {},
  { status = 'new', ...changes }: Partial<Job> & { status?: MarkStatus } = {},
): Job {
  return {
    opening: anOpening({ id, title: `Vacante ${id}`, ...opening }),
    match: score === null ? null : aMatch({ score }),
    mark: { status, reason: null },
    sameJob: [],
    ...changes,
  };
}

export function anExplanation(changes: Partial<Explanation> = {}): Explanation {
  return {
    ...aMatch({ score: 90 }),
    isProfileOutdated: false,
    isContentOutdated: false,
    groups: [
      { name: 'technologies', points: 45, maximum: 45 },
      { name: 'experience', points: 25, maximum: 25 },
      { name: 'role', points: 15, maximum: 15 },
      { name: 'desirable', points: 5, maximum: 10 },
      { name: 'conditions', points: 0, maximum: 5 },
    ],
    requirements: [],
    warnings: [],
    cvHighlights: [],
    bestCase: null,
    bestCaseUrl: null,
    ...changes,
  };
}
