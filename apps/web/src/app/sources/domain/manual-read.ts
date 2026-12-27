import type { Source } from './source';

const MINUTE_MS = 60 * 1000;
/** The API respects this between two reads of a site. */
const PAUSE_MS = 15 * MINUTE_MS;

/** Why a site cannot be read by hand now, or null when it can. */
export function whyNotNow(
  source: Source,
  sources: readonly Source[],
  now: Date,
): string | null {
  if (source.isRunning) return 'Puede tardar un minuto';
  if (!source.enabled) {
    return 'Prendela para leerla. Sus vacantes siguen guardadas';
  }
  // The API plans the next read of every site that is on, unless it reads none.
  if (source.nextRunAt === null) return 'La API tiene las lecturas apagadas';
  if (sources.some(({ isRunning }) => isRunning)) {
    return 'Esperá a que termine la otra';
  }
  const lastEnd = source.lastRun ? Date.parse(source.lastRun.finishedAt) : 0;
  const wait = lastEnd + PAUSE_MS - now.getTime();
  return wait > 0
    ? `Podés repetirla en ${Math.ceil(wait / MINUTE_MS)} min`
    : null;
}

/** Why the API did not start a read, from its answer. */
export function refusalText(
  status: number,
  retryAfterSeconds: number | null,
): string {
  switch (status) {
    case 409:
      return 'Ahora no se puede leer: hay otra lectura en curso, o está apagada.';
    case 429: {
      const wait = retryAfterSeconds
        ? `${Math.ceil(retryAfterSeconds / 60)} min`
        : 'unos minutos';
      return `Se leyó hace poco. Podés repetirla en ${wait}.`;
    }
    default:
      return 'No se pudo empezar la lectura. Probá de nuevo.';
  }
}

/**
 * What a read by hand gave, once it ended. `previousEnd` is the one of the run
 * before it: when it is still the last one, this read could not be stored.
 */
export function resultText(
  { name, lastRun }: Source,
  previousEnd: string | null,
): string {
  if (
    !lastRun ||
    lastRun.finishedAt === previousEnd ||
    lastRun.status === 'failed'
  ) {
    return `${name}: no se pudo leer`;
  }
  if (lastRun.status === 'empty') {
    return `${name}: leída, pero no mostró ninguna vacante`;
  }
  if (lastRun.added === 0) return `${name}: leída, sin vacantes nuevas`;
  return `${name}: leída, ${lastRun.added} ${lastRun.added === 1 ? 'vacante nueva' : 'vacantes nuevas'} de todo tipo`;
}
