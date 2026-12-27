import {
  dayAndHourText,
  daysBetween,
  dayText,
  hourText,
} from '../../shared/domain/la-paz-time';
import type { Source, SourceRun } from './source';

export type StateKind = 'good' | 'reading' | 'off' | 'down' | 'doubtful';

export interface SourceState {
  kind: StateKind;
  text: string;
}

const RECENT_MS = 60 * 1000;

/** How a site is and when it was read, in one sentence. */
export function sourceState(source: Source, now: Date): SourceState {
  const { enabled, failingSince, isRunning, lastRun } = source;
  if (isRunning) return { kind: 'reading', text: 'Leyendo ahora' };
  const when = lastRun && whenText(new Date(lastRun.finishedAt), now);
  if (!enabled) return { kind: 'off', text: offText(lastRun?.status, when) };
  if (failingSince !== null) {
    const since = sinceText(new Date(failingSince), now);
    const text =
      lastRun?.status === 'empty'
        ? `Sin vacantes desde ${since}, leída ${when}`
        : `No responde desde ${since}, último intento ${when}`;
    return { kind: 'down', text };
  }
  // One bad read is not enough for the API to say that it is down.
  switch (lastRun?.status) {
    case 'ok':
      return { kind: 'good', text: `Funciona bien, leída ${when}` };
    case 'failed':
      return { kind: 'doubtful', text: `La última lectura falló ${when}` };
    case 'empty':
      return { kind: 'doubtful', text: `No mostró vacantes, leída ${when}` };
    case undefined:
      return { kind: 'doubtful', text: 'Todavía no se leyó' };
  }
}

/** How all of them are. The ones that are off are not a problem. */
export function summaryText(sources: readonly Source[]): {
  text: string;
  hasProblems: boolean;
} {
  const on = sources.filter(({ enabled }) => enabled);
  const down = on.filter(({ failingSince }) => failingSince !== null).length;
  if (down > 0) return { text: `${down} con problemas`, hasProblems: true };
  const text = on.length === 0 ? 'Todo apagado' : 'Todo en orden';
  return { text, hasProblems: false };
}

function offText(
  status: SourceRun['status'] | undefined,
  when: string | null,
): string {
  switch (status) {
    case undefined:
      return 'Apagada, todavía no se leyó';
    case 'failed':
      return `Apagada, la última lectura falló ${when}`;
    case 'ok':
    case 'empty':
      return `Apagada, leída por última vez ${when}`;
  }
}

/** "recién", "a las 15:00", "ayer a las 19:00" or "el 22 ene a las 7:00". */
function whenText(date: Date, now: Date): string {
  if (now.getTime() - date.getTime() < RECENT_MS) return 'recién';
  return daysBetween(date, now) === 0
    ? `a las ${hourText(date)}`
    : dayAndHourText(date, now);
}

function sinceText(date: Date, now: Date): string {
  const days = daysBetween(date, now);
  if (days > 1) return dayText(date, now);
  const hour = `las ${hourText(date)}`;
  return days === 1 ? `ayer a ${hour}` : hour;
}
