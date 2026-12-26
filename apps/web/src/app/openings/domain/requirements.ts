import type { Requirement, RequirementStatus } from './explanation';
import { toNormalCase } from './normal-case';

const ORDER: RequirementStatus[] = ['missing', 'partial', 'met'];

const STATUS_NAMES: Record<RequirementStatus, string> = {
  missing: 'Te falta',
  partial: 'En parte',
  met: 'Cumplís',
};

export function mostMissingFirst(
  requirements: readonly Requirement[],
): Requirement[] {
  return requirements.toSorted(
    (one, other) => ORDER.indexOf(one.status) - ORDER.indexOf(other.status),
  );
}

export function statusText({
  status,
  importance,
}: Pick<Requirement, 'status' | 'importance'>): string {
  const name = STATUS_NAMES[status];
  return importance === 'desirable' ? `${name}, deseable` : name;
}

/** "api-de-reservas" is "API de Reservas". */
export function caseName(id: string): string {
  return toNormalCase(id.split('-').filter(Boolean).join(' ').toUpperCase());
}
