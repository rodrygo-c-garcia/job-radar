/** Lower case, without accents and with single spaces. */
export function toPlain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/** What finds the texts that have every word, or a part of it, in any order. */
export function finderOf(words: string): (text: string) => boolean {
  const asked = toPlain(words).split(' ').filter(Boolean);
  return (text) => {
    const plain = toPlain(text);
    return asked.every((word) => plain.includes(word));
  };
}
