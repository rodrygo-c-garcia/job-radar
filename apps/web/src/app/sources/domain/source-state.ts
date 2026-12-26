import {
  dateText,
  daysBetween,
  dayText,
  hourText,
} from '../../shared/domain/la-paz-time';
import type { Source } from './source';

export type StateKind = 'good' | 'reading' | 'off' | 'down' | 'doubtful';

export interface SourceState {
  kind: StateKind;
  text: string;
}

const RECENT_MS = 60 * 1000;

export function sourceState(source: Source, now: Date): SourceState {
  const { enabled, failingSince, isRunning, lastRun } = source;
  if (isRunning) return { kind: 'reading', text: 'Leyendo ahora' };
  if (!enabled) return { kind: 'off', text: 'Apagada' };
  if (failingSince !== null) {
    const what = lastRun?.status === 'empty' ? 'Sin vacantes' : 'No responde';
    const since = sinceText(new Date(failingSince), now);
    return { kind: 'down', text: `${what} desde ${since}` };
  }
  // One bad read is not enough for the API to say that it is down.
  switch (lastRun?.status) {
    case 'ok':
      return { kind: 'good', text: 'Funciona bien' };
    case 'failed':
      return { kind: 'doubtful', text: 'La última lectura falló' };
    case 'empty':
      return { kind: 'doubtful', text: 'La última vez no mostró vacantes' };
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

export function lastRunText({ lastRun }: Source, now: Date): string {
  if (!lastRun) return 'Nunca';
  const end = new Date(lastRun.finishedAt);
  if (now.getTime() - end.getTime() < RECENT_MS) return 'Recién';
  return shortText(end, now);
}

export function nextRunText({ nextRunAt }: Source, now: Date): string {
  if (nextRunAt === null) return 'Sin programar';
  const next = new Date(nextRunAt);
  return next <= now ? 'En unos minutos' : shortText(next, now);
}

/** "15:00", "Ayer, 19:00" or "22 ene, 7:00". */
function shortText(date: Date, now: Date): string {
  const days = daysBetween(now, date);
  if (days === 0) return hourText(date);
  const day = Math.abs(days) === 1 ? dayText(date, now) : dateText(date, now);
  return `${day.charAt(0).toUpperCase()}${day.slice(1)}, ${hourText(date)}`;
}

function sinceText(date: Date, now: Date): string {
  const days = daysBetween(date, now);
  if (days > 1) return dayText(date, now);
  const hour = `las ${hourText(date)}`;
  return days === 1 ? `ayer a ${hour}` : hour;
}
