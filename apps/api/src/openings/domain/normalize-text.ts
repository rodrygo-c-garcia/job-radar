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
