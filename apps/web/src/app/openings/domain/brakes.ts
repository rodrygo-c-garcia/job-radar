import { toNormalCase } from './normal-case';
import type { Workplace } from './opening';

/** The one of a job that he cannot do from here. */
export const PLACE_BRAKE = 'not-from-here';

const BRAKE_TEXTS = new Map([
  ['main-technology-missing', 'Te falta la tecnología principal'],
  ['unpaid-internship', 'Es una pasantía sin paga'],
  ['internship-pay-unknown', 'Es una pasantía y no aclara si es paga'],
  ['above-his-experience', 'Piden más experiencia de la que tenés'],
  ['no-technologies', 'El aviso no nombra ninguna tecnología'],
]);

/** What the words of a brake need to know of its job. */
export interface PlacedJob {
  /** As published. */
  location: string;
  workplace: Workplace | null;
}

/** Null for a brake that the panel does not know yet. */
export function brakeText(name: string, job: PlacedJob): string | null {
  if (name === PLACE_BRAKE) return placeBrakeText(job);
  return BRAKE_TEXTS.get(name) ?? null;
}

/** The same words as the alerts. An office is said first, wherever it is. */
function placeBrakeText({ location, workplace }: PlacedJob): string {
  if (workplace?.mode !== 'hybrid' && workplace?.mode !== 'on-site') {
    return 'No se puede hacer desde Bolivia';
  }
  const place = toNormalCase(location.trim());
  return place && !/remot/i.test(place)
    ? `Pide ir a la oficina en ${place}`
    : 'Pide ir a la oficina';
}
