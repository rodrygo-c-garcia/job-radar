/** The one of the user, as the API writes it. */
export const HOME = 'BO';

const NAMES = new Intl.DisplayNames('es', { type: 'region', fallback: 'none' });
const CODE = /^[a-z]{2}$/i;
/** What the standard keeps for a region that is not known. */
const UNKNOWN = 'ZZ';

/** "Perú" for `PE`, in any case. Null for what is not a country. */
export function countryName(code: string): string | null {
  const isCode = CODE.test(code) && code.toUpperCase() !== UNKNOWN;
  return isCode ? (NAMES.of(code.toUpperCase()) ?? null) : null;
}

/** "Chile y Perú", or "Chile e Italia". */
export function namesInWords(
  names: readonly string[],
  joiner: 'y' | 'o',
): string {
  const type = joiner === 'y' ? 'conjunction' : 'disjunction';
  return new Intl.ListFormat('es', { type }).format(names);
}
