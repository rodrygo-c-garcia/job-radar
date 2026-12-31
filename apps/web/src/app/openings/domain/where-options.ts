import { BOLIVIA, countryName, OTHERS } from '../../shared/domain/countries';
import { hasClosed } from './dates';
import { filterJobs, type Filters } from './filters';
import { isInView } from './mark';
import type { Job } from './opening';
import { PLACES } from './place';
import { ANYWHERE, isInWhere, LATAM, type Where, whereKey } from './where';

/** The first ones of the list. Any other one goes after them, by its name. */
const FIRST_COUNTRIES = ['cl', 'pe', 'co', 'py'];

export interface WhereOption {
  /** What tells one from another. */
  id: string;
  where: Where;
  name: string;
  /** The jobs that the user will see with it and the other filters. */
  count: number;
}

export interface WhereGroup {
  /** Null for the ones of every country. */
  title: string | null;
  options: WhereOption[];
}

/**
 * What can be chosen: the places that have jobs now, and the chosen one. One
 * with only closed jobs is there when the other filters show them.
 */
export function whereGroups(
  jobs: readonly Job[],
  { text, where: chosen, view }: Filters,
  now: Date,
): WhereGroup[] {
  const passing = filterJobs(jobs, { text, where: ANYWHERE }).filter((job) =>
    isInView(job, view, now),
  );
  const open = jobs.filter(({ opening }) => !hasClosed(opening, now));

  const optionOf = (name: string, where: Where): WhereOption[] => {
    const isThere = ({ opening, match }: Job) =>
      isInWhere(opening, where, match?.workplace);
    const id = whereKey(where);
    const count = passing.filter(isThere).length;
    const isOffered =
      count > 0 ||
      id === whereKey(ANYWHERE) ||
      id === whereKey(chosen) ||
      open.some(isThere);
    return isOffered ? [{ id, where, name, count }] : [];
  };

  const groups: WhereGroup[] = [
    {
      title: null,
      options: [
        optionOf('Cualquier lugar', ANYWHERE),
        optionOf('Todo lo remoto', { country: null, place: 'remoto' }),
      ].flat(),
    },
    {
      title: 'Bolivia',
      options: [
        optionOf('Toda Bolivia', { country: BOLIVIA, place: null }),
        ...PLACES.map(({ value, name }) =>
          optionOf(name, { country: BOLIVIA, place: value }),
        ),
      ].flat(),
    },
    {
      title: 'Otros países, remoto',
      options: [
        optionOf('Todos estos países', { country: OTHERS, place: null }),
        ...otherCountries(jobs, chosen).map(({ code, name }) =>
          optionOf(name, { country: code, place: null }),
        ),
        optionOf('Remoto LATAM', { country: LATAM, place: null }),
      ].flat(),
    },
  ];
  return groups.filter(({ options }) => options.length > 0);
}

function otherCountries(
  jobs: readonly Job[],
  { country }: Where,
): { code: string; name: string }[] {
  const codes = new Set(
    jobs.flatMap(({ opening }) =>
      opening.countries.map((code) => code.toLowerCase()),
    ),
  );
  if (country) codes.add(country);
  codes.delete(BOLIVIA);
  const orderOf = (code: string) =>
    FIRST_COUNTRIES.includes(code)
      ? FIRST_COUNTRIES.indexOf(code)
      : FIRST_COUNTRIES.length;
  return [...codes]
    .flatMap((code) => {
      const name = countryName(code);
      return name ? { code, name } : [];
    })
    .toSorted(
      (one, other) =>
        orderOf(one.code) - orderOf(other.code) ||
        one.name.localeCompare(other.name, 'es'),
    );
}
