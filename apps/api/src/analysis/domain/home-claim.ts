import { wordsOf } from './contact-data.js';

/**
 * They say where the candidate lives. What a posting asks for has other forms,
 * as "residir en" or "que vivas en", and "si no vivís en" says nothing of him.
 */
const CLAIMS = [
  /(?<! (?:no|si)) (?:vivis|vives|residis|resides|radicas) /,
  / al (?:vivir|residir|radicar) /,
  / estas (?:viviendo|residiendo|radicado|ubicado) /,
  / sos residente /,
  / (?:en|de|a|con) tu (?:ciudad|ubicacion|lugar de residencia) /,
];

/** The profile has where he would work, and never where he lives. */
export function saysWhereHeLives(text: string): boolean {
  const words = wordsOf(text);
  return CLAIMS.some((claim) => claim.test(words));
}
