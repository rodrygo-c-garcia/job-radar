/** The one of the user, as the API writes it. */
export const HOME = 'BO';

/** The values of `pais` in the URL that are not the code of another country. */
export const BOLIVIA = HOME.toLowerCase();
export const OTHERS = 'otros';

/** The same ones as in the API, in `place-names.ts`. */
const LATAM_CODES = new Set(
  'AR BO BR CL CO CR CU DO EC GT HN MX NI PA PE PR PY SV UY VE'.split(' '),
);

const NAMES = new Intl.DisplayNames('es', { type: 'region', fallback: 'none' });
const CODE = /^[a-z]{2}$/i;
/** What the standard keeps for a region that is not known. */
const UNKNOWN = 'ZZ';

/** "Perú" for `PE`, in any case. Null for what is not a country. */
export function countryName(code: string): string | null {
  const isCode = CODE.test(code) && code.toUpperCase() !== UNKNOWN;
  return isCode ? (NAMES.of(code.toUpperCase()) ?? null) : null;
}

export function isInLatam(code: string): boolean {
  return LATAM_CODES.has(code);
}

/** "Chile y Perú", or "Chile e Italia". */
export function namesInWords(
  names: readonly string[],
  joiner: 'y' | 'o',
): string {
  const type = joiner === 'y' ? 'conjunction' : 'disjunction';
  return new Intl.ListFormat('es', { type }).format(names);
}
