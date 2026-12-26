/** A line of the tape, which several rows can share. */
export interface ScoreLine {
  score: number;
  /** The rows, from top to bottom. */
  ids: number[];
}

export interface RowBox {
  top: number;
  height: number;
}

/** From the ends of the tape to its 0 and its 100. */
const TAPE_MARGIN = 20;
const BRACKET_WIDTH = 12;
/** From the ends of the bracket to the ends of its rows. */
const BRACKET_INSET = 10;

/** Rows with the same score that are together have one line. */
export function sharedLines(
  rows: readonly { id: number; score: number | null }[],
): ScoreLine[] {
  const lines: ScoreLine[] = [];
  for (const { id, score } of rows) {
    if (score === null) continue;
    const last = lines.at(-1);
    if (last?.score === score) last.ids.push(id);
    else lines.push({ score, ids: [id] });
  }
  return lines;
}

/** Where a score is in a tape of this height. */
export function tapeY(score: number, height: number): number {
  return TAPE_MARGIN + (1 - score / 100) * (height - 2 * TAPE_MARGIN);
}

/** From a height of the tape, at the left, to its rows, at the right. */
export function linePath(
  from: number,
  rows: readonly RowBox[],
  width: number,
): string {
  const first = rows[0];
  const last = rows.at(-1);
  if (!first || !last) return '';
  if (rows.length === 1) return curve(from, middle(first), width);

  const top = first.top + BRACKET_INSET;
  const bottom = last.top + last.height - BRACKET_INSET;
  const spine = width - BRACKET_WIDTH;
  // Straight when the score is in front of the bracket.
  const isInFront = from >= top && from <= bottom;
  const entry = isInFront ? from : (top + bottom) / 2;
  return `${curve(from, entry, spine)}M${width} ${top}H${spine}V${bottom}H${width}`;
}

function curve(from: number, to: number, width: number): string {
  const half = width / 2;
  return `M0 ${from}C${half} ${from} ${half} ${to} ${width} ${to}`;
}

function middle({ top, height }: RowBox): number {
  return top + height / 2;
}
