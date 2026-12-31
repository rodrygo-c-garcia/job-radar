import {
  BOLIVIA,
  countryName as nameOf,
  HOME,
  OTHERS,
} from '../../shared/domain/countries';
import { finderOf } from '../../shared/domain/plain-text';
import type { Source } from './source';
import { isCountKnown, type JobCounts } from './source-numbers';

/** What the filters need to know of each site. */
export interface Site {
  source: Source;
  /** Null while they are not known. */
  counts: JobCounts | null;
}

export interface SourceView {
  /** The one of `ver` in the URL. */
  value: string;
  name: string;
  /** To go after "fuentes". */
  words: string;
  /** Why no site is in it. */
  whyNone: string;
  /** Whether it needs to know how many jobs fit him. */
  isOfJobs: boolean;
  has: (site: Site) => boolean;
}

export interface SourceFilters {
  /** Words of the name of the site. */
  text: string;
  /** `bo`, `otros` or the code of another country. Null is any. */
  country: string | null;
  view: SourceView;
}

const ALL: SourceView = {
  value: 'todas',
  name: 'Todas',
  words: '',
  whyNone: '',
  isOfJobs: false,
  has: () => true,
};

/** In the order of the page. The first one is the default. */
const VIEWS: readonly SourceView[] = [
  ALL,
  {
    value: 'para-vos',
    name: 'Para vos',
    words: 'con vacantes para vos',
    whyNone: 'Por ahora ninguna de sus vacantes encaja con tu CV.',
    isOfJobs: true,
    has: (site) => site.source.enabled && (fitsOf(site) ?? 0) > 0,
  },
  {
    value: 'ninguna-para-vos',
    name: 'Ninguna para vos',
    words: 'sin vacantes para vos',
    whyNone: 'Todas las prendidas tienen alguna que encaja con tu CV.',
    isOfJobs: true,
    has: (site) => site.source.enabled && fitsOf(site) === 0,
  },
  {
    value: 'con-problemas',
    name: 'Con problemas',
    words: 'con problemas',
    whyNone: 'Ninguna de las prendidas está caída.',
    isOfJobs: false,
    has: ({ source }) => source.enabled && source.failingSince !== null,
  },
  {
    value: 'apagadas',
    name: 'Apagadas',
    words: 'apagadas',
    whyNone: 'Las tenés todas prendidas.',
    isOfJobs: false,
    has: ({ source }) => !source.enabled,
  },
];

/** Null when it is not known, which is not the same as none. */
function fitsOf({ source, counts }: Site): number | null {
  return counts && isCountKnown(source, counts) ? counts.fits : null;
}

/** What the URL asks for. What is not known is as if it was not there. */
export function readFilters(
  q: string | undefined,
  pais: string | undefined,
  ver: string | undefined,
): SourceFilters {
  return {
    // One that is twice in the URL is a list.
    text: String(q ?? ''),
    country: readCountry(String(pais ?? '').toLowerCase()),
    view: VIEWS.find(({ value }) => value === ver) ?? ALL,
  };
}

function readCountry(code: string): string | null {
  return code === OTHERS || nameOf(code) !== null ? code : null;
}

/** The filters as the URL has them, without the usual ones. */
export function addressOf({ text, country, view }: SourceFilters) {
  return { q: text, pais: country ?? '', ver: viewAddress(view.value) };
}

export function viewAddress(value: string): string {
  return value === ALL.value ? '' : value;
}

export function filterSites<T extends Site>(
  sites: readonly T[],
  { text, country, view }: SourceFilters,
): T[] {
  const isFound = finderOf(text);
  return sites.filter(
    (site) =>
      isInCountry(site.source, country) &&
      isFound(site.source.name) &&
      view.has(site),
  );
}

function isInCountry(source: Source, country: string | null): boolean {
  switch (country) {
    case null:
      return true;
    case OTHERS:
      return source.country !== HOME;
    default:
      return source.country === country.toUpperCase();
  }
}

/** Whether what a mark has cannot be said yet. */
export function isWaitingForJobs(
  sites: readonly Site[],
  { isOfJobs }: SourceView,
): boolean {
  return isOfJobs && sites.some(({ counts }) => counts === null);
}

/** How many sites he will see with those filters. Null when it is not known. */
function countSites(
  sites: readonly Site[],
  filters: SourceFilters,
): number | null {
  if (isWaitingForJobs(sites, filters.view)) return null;
  return filterSites(sites, filters).length;
}

/**
 * Each mark, with its number under the other filters. `sites` is null while
 * they are not known.
 */
export function countViews(
  sites: readonly Site[] | null,
  filters: SourceFilters,
) {
  return VIEWS.map((view) => ({
    value: view.value,
    name: view.name,
    count: sites && countSites(sites, { ...filters, view }),
  }));
}

/** What can be chosen: the countries that a site has, and the chosen one. */
export function countryOptions(sites: readonly Site[], filters: SourceFilters) {
  const codes = new Set(
    sites.flatMap(({ source }) => source.country?.toLowerCase() ?? []),
  );
  if (filters.country) codes.add(filters.country);
  codes.delete(BOLIVIA);
  codes.delete(OTHERS);
  const others = [...codes]
    .filter((code) => nameOf(code) !== null)
    .toSorted((one, other) =>
      countryName(one).localeCompare(countryName(other), 'es'),
    );
  return [null, BOLIVIA, OTHERS, ...others].map((country) => ({
    id: country ?? '',
    name: countryName(country),
    count: countSites(sites, { ...filters, country }),
  }));
}

export function countryName(country: string | null): string {
  if (country === null) return 'Cualquier país';
  return country === OTHERS ? 'Otros países' : (nameOf(country) ?? country);
}

/** Why the filters show nothing, when there are sites. */
export function emptySites(
  sites: readonly Site[],
  filters: SourceFilters,
): { title: string; why: string } {
  const { text, country, view } = filters;
  const words = text.trim();
  const title = [
    'No hay fuentes',
    view.words,
    country &&
      `de ${country === OTHERS ? 'otros países' : countryName(country)}`,
    words && `con «${words}»`,
  ]
    .filter(Boolean)
    .join(' ');
  return { title, why: whyNone(sites, filters) };
}

/** The filter that has nothing by itself, or all of them. */
function whyNone(
  sites: readonly Site[],
  { text, country, view }: SourceFilters,
): string {
  const hasNone = (change: Partial<SourceFilters>) =>
    filterSites(sites, { text: '', country: null, view: ALL, ...change })
      .length === 0;
  if (hasNone({ text })) return 'Ningún sitio tiene ese nombre.';
  if (hasNone({ country })) return 'Todavía no leemos ningún sitio de ahí.';
  if (!hasNone({ view })) return 'Con todo eso a la vez no aparece ninguna.';
  const on = sites.filter(({ source }) => source.enabled);
  if (on.length === 0) return 'Las tenés todas apagadas.';
  if (view.isOfJobs && on.some((site) => fitsOf(site) === null)) {
    return 'De las que no se pudieron leer no lo sabemos.';
  }
  return view.whyNone;
}
