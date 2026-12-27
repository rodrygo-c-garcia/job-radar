import { brakeText, PLACE_BRAKE, type PlacedJob } from './brakes';
import type { ScoreGroup } from './explanation';
import type { Brake } from './opening';
import { GROUP_NAMES, GROUP_WORDS, isKnownGroup } from './score-groups';

export interface BarGroup {
  /** The one of the API. */
  name: string;
  label: string;
  meaning: string;
  /** The points in words. */
  result: string;
  /** Whole ones, with the groups that are there adding up to 100. */
  points: number;
  maximum: number;
}

export interface BarPart {
  /** The position of its group. The limit can split one in two parts. */
  group: number;
  start: number;
  end: number;
  /** Over the lowest limit, so it does not count. */
  isOver: boolean;
}

export interface BarBrake {
  limit: number;
  text: string;
}

export interface ScoreBar {
  /** Before the brakes. */
  sum: number;
  groups: BarGroup[];
  parts: BarPart[];
  /** The one that decides. */
  brake: BarBrake | null;
  otherBrakes: BarBrake[];
  /** The words of the posting behind the brake of the place, or empty. */
  placeQuote: string;
  /** What the posting does not mention, or null when it has it all. */
  leftOut: string | null;
  /** The whole bar in words. */
  description: string;
}

interface Limits {
  lowest: number;
  highest: number;
}

const NO_LIMITS: Limits = { lowest: 0, highest: 100 };

/** A group with its exact points, from 0 to 100 as the score. */
interface ScaledGroup {
  name: string;
  points: number;
  maximum: number;
}

export function scoreBar(
  scoreGroups: readonly ScoreGroup[],
  brakes: readonly Brake[],
  job: PlacedJob,
): ScoreBar {
  const total = scoreGroups.reduce((sum, { maximum }) => sum + maximum, 0);
  const scaled = scoreGroups.map(({ name, points, maximum }) => ({
    name,
    points: scale(points, total),
    maximum: scale(maximum, total),
  }));
  const [brake = null, ...otherBrakes] = brakes
    .toSorted((one, other) => one.limit - other.limit)
    .map((one) => describeBrake(one, job));
  // Added before scaling: a half must round up, as in the API.
  const points = scoreGroups.reduce((sum, group) => sum + group.points, 0);
  const sum = Math.round(scale(points, total));
  const groups = describeGroups(scaled, sum);

  return {
    sum,
    groups,
    parts: partsOf(scaled, brake?.limit ?? 100),
    brake,
    otherBrakes,
    placeQuote: brakes.some(({ name }) => name === PLACE_BRAKE)
      ? (job.workplace?.evidence ?? '')
      : '',
    leftOut: leftOutText(scoreGroups),
    description: describe(sum, groups, brake),
  };
}

function describeGroups(groups: ScaledGroup[], sum: number): BarGroup[] {
  const maximums = toWhole(
    groups.map(({ maximum }) => maximum),
    100,
  );
  const limits = groups.map((group, index) =>
    limitsOf(group, maximums[index] ?? 0),
  );
  const points = toWhole(
    groups.map((group) => group.points),
    sum,
    limits,
  );
  return groups.map((group, index) => {
    const words = isKnownGroup(group.name) ? GROUP_WORDS[group.name] : null;
    return {
      name: group.name,
      label: words?.label ?? 'Otros puntos',
      meaning: words?.meaning ?? '',
      result: resultText(group),
      points: points[index] ?? 0,
      maximum: maximums[index] ?? 0,
    };
  });
}

/** So that only a group with everything has all of its points. */
function limitsOf({ points, maximum }: ScaledGroup, whole: number): Limits {
  if (points === 0) return { lowest: 0, highest: 0 };
  if (points === maximum) return { lowest: whole, highest: whole };
  return { lowest: 1, highest: Math.max(whole - 1, 1) };
}

/**
 * The numbers without decimals and, if their limits let them, with that sum:
 * the ones that lose or win the most with the rounding change by one.
 */
function toWhole(
  numbers: readonly number[],
  sum: number,
  limits: readonly Limits[] = numbers.map(() => NO_LIMITS),
): number[] {
  const parts = numbers.map((exact, index) => {
    const { lowest, highest } = limits[index] ?? NO_LIMITS;
    const whole = Math.min(Math.max(Math.round(exact), lowest), highest);
    return { exact, lowest, highest, whole };
  });
  for (;;) {
    const step = Math.sign(
      sum - parts.reduce((total, { whole }) => total + whole, 0),
    );
    const errorOf = ({ exact, whole }: (typeof parts)[number]) =>
      Math.abs(whole + step - exact);
    const [best] = parts
      .filter(
        (part) =>
          part.whole + step >= part.lowest &&
          part.whole + step <= part.highest &&
          errorOf(part) < 1.5,
      )
      .toSorted((one, other) => errorOf(one) - errorOf(other));
    if (step === 0 || !best) return parts.map(({ whole }) => whole);
    best.whole += step;
  }
}

function resultText({ points, maximum }: ScaledGroup): string {
  if (points === 0) return 'No cumplís';
  if (points === maximum) return 'Cumplís todo';
  return points > maximum / 2 ? 'Cumplís la mayoría' : 'Cumplís una parte';
}

function leftOutText(groups: readonly ScoreGroup[]): string | null {
  if (groups.length === 0) return null;
  const present = groups.map(({ name }) => name);
  const absences = GROUP_NAMES.filter((name) => !present.includes(name)).map(
    (name) => GROUP_WORDS[name].absence,
  );
  const last = absences.pop();
  if (!last) return null;
  const all =
    absences.length === 0 ? last : `${absences.join(', no ')} ni ${last}`;
  return `Este aviso no ${all}, así que esos puntos se repartieron entre los demás.`;
}

function scale(value: number, total: number): number {
  return total === 0 ? 0 : Number(((value * 100) / total).toFixed(6));
}

function partsOf(groups: readonly ScaledGroup[], limit: number): BarPart[] {
  const parts: BarPart[] = [];
  let start = 0;
  for (const [group, { points }] of groups.entries()) {
    if (points === 0) continue;
    const end = Number((start + points).toFixed(6));
    if (start < limit && end > limit) {
      parts.push(
        { group, start, end: limit, isOver: false },
        { group, start: limit, end, isOver: true },
      );
    } else {
      parts.push({ group, start, end, isOver: start >= limit });
    }
    start = end;
  }
  return parts;
}

function describeBrake({ name, limit }: Brake, job: PlacedJob): BarBrake {
  const text = brakeText(name, job);
  if (!text) return { limit, text: `Tope ${limit}` };
  const inside = text.charAt(0).toLowerCase() + text.slice(1);
  return { limit, text: `Tope ${limit}: ${inside}` };
}

function describe(
  sum: number,
  groups: readonly BarGroup[],
  brake: BarBrake | null,
): string {
  const sentences = [
    `Suma ${sum} de 100`,
    ...groups.map(
      ({ label, points, maximum }) =>
        `${label}: ${points} de ${maximum} puntos`,
    ),
  ];
  if (brake) sentences.push(brake.text);
  return sentences.map((sentence) => `${sentence}.`).join(' ');
}
