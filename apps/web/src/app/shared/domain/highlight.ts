import { EXACT_NAMES, signOf, TECHNOLOGY_NAMES } from './technologies';

export interface TextPart {
  text: string;
  isTechnology: boolean;
}

/** One letter is a common word too, such as the language "C". */
const MAX_EXACT_LENGTH = 1;
const EXACT = new Set(EXACT_NAMES.map((name) => name.toLowerCase()));

/** What separates the names of a list, as in "Java, Kotlin o Go". */
const LIST_SEPARATOR = /[,;()]|\s\/\s|\s(?:o|y|e|u)\s/u;

/**
 * The text in parts, to make its technologies stand out: the ones that the
 * panel knows and the ones of `names`, as whole words. All the parts together
 * are the same text.
 */
export function splitTechnologies(
  text: string,
  names: readonly string[] = [],
): TextPart[] {
  const known = [...TECHNOLOGY_NAMES, ...EXACT_NAMES, ...names];
  // The longest first, so "Spring Boot" is not found as "Spring".
  const words = known
    .filter((name) => /\p{L}/u.test(name))
    .toSorted((one, other) => other.length - one.length)
    .map((name) => escapeSigns(name));
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}_#+])(?:${words.join('|')})(?![\\p{L}\\p{N}_#+]|\\.\\p{L})`,
    'giu',
  );

  const parts: TextPart[] = [];
  let end = 0;
  for (const { 0: found, index } of text.matchAll(pattern)) {
    if (!isWritten(found, known)) continue;
    parts.push({ text: text.slice(end, index), isTechnology: false });
    parts.push({ text: found, isTechnology: true });
    end = index + found.length;
  }
  parts.push({ text: text.slice(end), isTechnology: false });
  return parts.filter((part) => part.text !== '');
}

/**
 * Its signs mean something else in a pattern, as the ones of "C++". A hyphen
 * does not, and the pattern would be wrong with it escaped.
 */
function escapeSigns(name: string): string {
  return name.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
}

/** Whether a common word is written as the name of a technology. */
function isWritten(found: string, known: readonly string[]): boolean {
  const isCommon =
    found.length <= MAX_EXACT_LENGTH || EXACT.has(found.toLowerCase());
  return !isCommon || known.includes(found);
}

/**
 * The names inside a requirement such as "Experiencia con NestJS o Express".
 * They are the words with a capital, but not the one that only starts the
 * sentence.
 */
export function namesIn(requirement: string): string[] {
  return requirement
    .split(LIST_SEPARATOR)
    .flatMap((part) => namesOf(part.trim()))
    .filter((name) => signOf(name).kind !== 'practice');
}

function namesOf(part: string): string[] {
  const words = part.split(/\s+/).filter(Boolean);
  if (words.every(isCapitalized)) return part ? [part] : [];
  const names: string[] = [];
  let name: string[] = [];
  for (const [index, word] of [...words, ''].entries()) {
    const isStart = index === 0 && !isOnlyAName(word);
    if (isCapitalized(word) && !isStart) {
      name.push(word);
    } else if (name.length > 0) {
      names.push(name.join(' '));
      name = [];
    }
  }
  return names;
}

function isCapitalized(word: string): boolean {
  return /^\.?\p{N}*\p{Lu}|^\p{Ll}\p{Lu}/u.test(word);
}

/** "NestJS", "S3" or "Node.js", and not a word that starts a sentence. */
function isOnlyAName(word: string): boolean {
  return /^.+[\p{Lu}\p{N}#+]|\.\p{L}/u.test(word);
}
