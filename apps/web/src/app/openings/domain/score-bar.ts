import type { Brake, ScoreGroup } from './explanation';

/** All of them from 0 to 100, as the score. */
export interface BarGroup {
  label: string;
  points: number;
  maximum: number;
}

export interface BarPart {
  /** Empty in the second half of a group that the limit splits. */
  label: string;
  points: number;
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
  /** The whole bar in words. */
  description: string;
}

const GROUP_NAMES = new Map([
  ['technologies', 'Tecnologías obligatorias'],
  ['experience', 'Años y nivel'],
  ['role', 'Tipo de puesto'],
  ['desirable', 'Deseables'],
  ['conditions', 'Condiciones'],
]);

const BRAKE_TEXTS = new Map([
  ['main-technology-missing', 'te falta la tecnología principal'],
  ['unpaid-internship', 'es una pasantía sin paga'],
  ['internship-pay-unknown', 'es una pasantía y no aclara si es paga'],
  ['above-his-experience', 'piden más experiencia de la que tenés'],
  ['no-technologies', 'el aviso no nombra ninguna tecnología'],
]);

const decimal = new Intl.NumberFormat('es', { maximumFractionDigits: 1 });

export function formatPoints(points: number): string {
  return decimal.format(points);
}

export function scoreBar(
  scoreGroups: readonly ScoreGroup[],
  brakes: readonly Brake[],
): ScoreBar {
  const total = scoreGroups.reduce((sum, { maximum }) => sum + maximum, 0);
  const groups = scoreGroups.map(({ name, points, maximum }) => ({
    label: GROUP_NAMES.get(name) ?? 'Otros puntos',
    points: scale(points, total),
    maximum: scale(maximum, total),
  }));
  const [brake = null, ...otherBrakes] = brakes
    .toSorted((one, other) => one.limit - other.limit)
    .map(describeBrake);
  // Added before scaling: a half must round up, as in the API.
  const points = scoreGroups.reduce((sum, group) => sum + group.points, 0);
  const sum = Math.round(scale(points, total));

  return {
    sum,
    groups,
    parts: partsOf(groups, brake?.limit ?? 100),
    brake,
    otherBrakes,
    description: describe(sum, groups, brake),
  };
}

function scale(value: number, total: number): number {
  return total === 0 ? 0 : Number(((value * 100) / total).toFixed(6));
}

function partsOf(groups: readonly BarGroup[], limit: number): BarPart[] {
  const parts: BarPart[] = [];
  let start = 0;
  for (const { label, points } of groups) {
    if (points === 0) continue;
    const end = Number((start + points).toFixed(6));
    if (start < limit && end > limit) {
      parts.push(
        { label, points, start, end: limit, isOver: false },
        { label: '', points, start: limit, end, isOver: true },
      );
    } else {
      parts.push({ label, points, start, end, isOver: start >= limit });
    }
    start = end;
  }
  return parts;
}

function describeBrake({ name, limit }: Brake): BarBrake {
  const text = BRAKE_TEXTS.get(name);
  return { limit, text: text ? `Tope ${limit}: ${text}` : `Tope ${limit}` };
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
        `${label}: ${formatPoints(points)} de ${formatPoints(maximum)}`,
    ),
  ];
  if (brake) sentences.push(brake.text);
  return sentences.map((sentence) => `${sentence}.`).join(' ');
}
