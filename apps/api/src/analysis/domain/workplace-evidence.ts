import { wordsOf } from './contact-data.js';
import { isEvidence } from './evidence.js';
import type { Workplace } from './job-reading.js';
import type { OpeningContent } from './opening-content.js';

const NOTHING_SAID: Workplace = {
  mode: 'unknown',
  fromBolivia: 'unknown',
  evidence: '',
};

/** Between the words of two places of the posting. */
const JOINTS = /\.{3}|…|[|;\n]|\s\/\s/;

/** Only what the posting says with its own words, or else nothing. */
export function provenWorkplace(
  workplace: Workplace,
  posting: OpeningContent,
): Workplace {
  return saysSomething(workplace) && isQuoted(workplace.evidence, posting)
    ? workplace
    : NOTHING_SAID;
}

export function saysSomething({ mode, fromBolivia }: Workplace): boolean {
  return mode !== 'unknown' || fromBolivia !== 'unknown';
}

/** Every piece, whatever its case, accents and punctuation. */
function isQuoted(
  evidence: string,
  { title, location, description }: OpeningContent,
): boolean {
  if (!isEvidence(evidence)) return false;
  const texts = [title, location, description].map(wordsOf);
  return evidence
    .split(JOINTS)
    .map(wordsOf)
    .every((piece) => texts.some((text) => text.includes(piece)));
}
