const BRAKE_TEXTS = new Map([
  ['main-technology-missing', 'Te falta la tecnología principal'],
  ['unpaid-internship', 'Es una pasantía sin paga'],
  ['internship-pay-unknown', 'Es una pasantía y no aclara si es paga'],
  ['above-his-experience', 'Piden más experiencia de la que tenés'],
  ['no-technologies', 'El aviso no nombra ninguna tecnología'],
]);

/** Null for a brake that the panel does not know yet. */
export function brakeText(name: string): string | null {
  return BRAKE_TEXTS.get(name) ?? null;
}
