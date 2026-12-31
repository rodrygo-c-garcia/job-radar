/**
 * The companies of the other sources, by their `companySlug`. Here they have
 * another name, as "XKTalent Inc. - Rimutee" for Rekluti, so nothing would tell
 * that it is the same job. The other sources have no page in Himalayas.
 */
export const READ_DIRECTLY: ReadonlySet<string> = new Set([
  'rekluti',
  // The same list as Rekluti.
  'rimutee',
  'joinready',
  'jalasoft',
  'assuresoft',
  'encora',
]);
