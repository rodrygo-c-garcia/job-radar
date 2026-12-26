/** The names of a text such as "Java, AWS (S3, SQS) y Docker.". */
export function splitNames(text: string): string[] {
  return text
    .replace(/\.\s*$/, '')
    .split(/,(?![^(]*\))|\s+(?:y|e|and)\s+(?![^(]*\))/)
    .map((name) => name.trim())
    .filter(Boolean);
}

/** The same key for names that differ only in case, accents or punctuation. */
export function nameKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\p{M}.]/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .trim();
}

export function nameKeys(names: readonly string[]): Set<string> {
  return new Set(names.map(nameKey));
}

/** Whether a name has another one as whole words, as "Apache Kafka" and "Kafka". */
export function hasName(name: string, keys: ReadonlySet<string>): boolean {
  const words = ` ${nameKey(name)} `;
  return [...keys].some((key) => words.includes(` ${key} `));
}
