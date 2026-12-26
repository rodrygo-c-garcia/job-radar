const MIN_STUCK_LENGTH = 4;

/** Lower case words without accents or punctuation, separated by one space. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * The normalized words of each sentence. A comma stays as a word of its own,
 * because it separates ideas inside a sentence.
 */
export function splitSentences(text: string): string[][] {
  return text
    .split(/[.;!?\n]/)
    .map((sentence) =>
      sentence
        .split(/(,)/)
        .flatMap((part) => (part === ',' ? part : wordsOf(part))),
    )
    .filter((words) => words.length > 0);
}

/** Whether a normalized text has any of the phrases, as whole words. */
export function hasAny(text: string, phrases: readonly string[]): boolean {
  return phrases.some((phrase) => ` ${text} `.includes(` ${phrase} `));
}

/**
 * As `hasAny`, for a text that lost its punctuation, as "arquitectoa" from
 * "Arquitecto/a" or "nodejs" from "Node.js": a phrase can have something stuck
 * before or after it. Short phrases still need to be whole words, because many
 * words start or end like them.
 */
export function hasAnyStuck(text: string, phrases: readonly string[]): boolean {
  return phrases.some((phrase) =>
    phrase.length < MIN_STUCK_LENGTH
      ? hasAny(text, [phrase])
      : ` ${text}`.includes(` ${phrase}`) || `${text} `.includes(`${phrase} `),
  );
}

export function removePhrases(
  text: string,
  phrases: readonly string[],
): string {
  return phrases
    .reduce((rest, phrase) => rest.replaceAll(` ${phrase} `, ' '), ` ${text} `)
    .trim();
}

function wordsOf(text: string): string[] {
  return normalizeText(text).split(' ').filter(Boolean);
}
