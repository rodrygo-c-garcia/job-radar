import { hasClosed } from './dates';
import type { Job, MarkStatus } from './opening';

export const MARK_NAMES: Record<MarkStatus, string> = {
  new: 'Sin ver',
  seen: 'Vista',
  interested: 'Me interesa',
  applied: 'Postulada',
  discarded: 'Descartada',
};

/** Optional, for the user to remember why. */
export const DISCARD_REASONS = [
  'No es mi stack',
  'Piden demasiada experiencia',
  'La paga o el contrato',
  'El lugar o la modalidad',
  'Otro motivo',
];

export interface View {
  /** The one of `ver` in the URL. */
  value: string;
  name: string;
  /** Null is any mark. */
  marks: readonly MarkStatus[] | null;
}

const TO_DECIDE: View = {
  value: 'por-decidir',
  name: 'Por decidir',
  marks: ['new', 'seen', 'interested'],
};

/** In the order of the page. The first one is the default. */
export const VIEWS: readonly View[] = [
  TO_DECIDE,
  { value: 'me-interesan', name: 'Me interesan', marks: ['interested'] },
  { value: 'postuladas', name: 'Postuladas', marks: ['applied'] },
  { value: 'descartadas', name: 'Descartadas', marks: ['discarded'] },
  { value: 'todas', name: 'Todas', marks: null },
];

export function readView(value: string | undefined): View {
  return VIEWS.find((view) => view.value === value) ?? TO_DECIDE;
}

/** A closed job stays in every view but the one of the jobs to decide. */
export function isInView(job: Job, view: View, now: Date): boolean {
  if (view === TO_DECIDE && hasClosed(job.opening, now)) return false;
  return view.marks?.includes(job.mark.status) ?? true;
}

export function isToDecide(job: Job, now: Date): boolean {
  return isInView(job, TO_DECIDE, now);
}

/** What a change of the user did, in words. */
export function changeMessage(from: MarkStatus, to: MarkStatus): string {
  switch (to) {
    case 'interested':
      return 'Guardada en Me interesan';
    case 'applied':
      return 'Quedó como postulada. ¡Suerte!';
    case 'discarded':
      return 'Descartada';
    case 'new':
    case 'seen':
      return from === 'interested'
        ? 'Ya no está en Me interesan'
        : 'Volvió a las que tenés por decidir';
  }
}
