/** A text with only these words says that there is no evidence. */
const NO_EVIDENCE = new Set(
  'no ninguna ninguno nada sin evidencia none null n a na'.split(' '),
);

export function isEvidence(text: string): boolean {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.some((word) => !NO_EVIDENCE.has(word));
}
