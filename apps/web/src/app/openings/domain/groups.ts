import { hasClosed } from './dates';
import type { ListedOpening, MatchLevel } from './opening';

export const LEVEL_NAMES: Record<MatchLevel, string> = {
  apply: 'Aplicá ya',
  try: 'Podés intentar',
  low: 'Sin aviso',
};

/** In the order of the page. */
const GROUPS = [
  {
    name: 'apply',
    title: LEVEL_NAMES.apply,
    note: '75 o más. Te avisa por Telegram.',
  },
  {
    name: 'try',
    title: LEVEL_NAMES.try,
    note: 'De 50 a 74. También te avisa.',
  },
  {
    name: 'low',
    title: LEVEL_NAMES.low,
    note: 'Menos de 50. Se guarda sin avisarte.',
  },
  {
    name: 'pending',
    title: 'Sin analizar',
    note: 'La IA las lee en los próximos minutos.',
  },
] as const;

export interface OpeningGroup {
  name: (typeof GROUPS)[number]['name'];
  title: string;
  note: string;
  openings: ListedOpening[];
}

/** The groups with something, each one already in order. */
export function groupOpenings(
  openings: readonly ListedOpening[],
): OpeningGroup[] {
  const sorted = openings.toSorted(byInterest);
  return GROUPS.map((group) => ({
    ...group,
    openings: sorted.filter(
      ({ match }) => (match?.level ?? 'pending') === group.name,
    ),
  })).filter((group) => group.openings.length > 0);
}

/** The title of the page. */
export function headline(
  openings: readonly ListedOpening[],
  now: Date,
): string {
  const count = openings.filter(
    ({ opening, match }) =>
      match?.level === 'apply' && !hasClosed(opening, now),
  ).length;
  if (count === 0) return 'Hoy no hay ninguna para aplicar ya';
  if (count === 1) return 'Hay 1 vacante para aplicar ya';
  return `Hay ${count} vacantes para aplicar ya`;
}

/** The highest score, then what closes first, then the newest. */
function byInterest(one: ListedOpening, other: ListedOpening): number {
  return (
    (other.match?.score ?? -1) - (one.match?.score ?? -1) ||
    compare(closingTime(one), closingTime(other)) ||
    Date.parse(other.opening.postedAt) - Date.parse(one.opening.postedAt)
  );
}

function closingTime({ opening }: ListedOpening): number {
  return opening.closesAt === null ? Infinity : Date.parse(opening.closesAt);
}

/** A subtraction of two infinites is not a number. */
function compare(one: number, other: number): number {
  return one === other ? 0 : one - other;
}
