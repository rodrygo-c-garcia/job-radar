import type { Requirement, RequirementStatus } from './explanation';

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

/** "tienda-inventada" is "Tienda Inventada". */
export function caseName(id: string): string {
  return id
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
