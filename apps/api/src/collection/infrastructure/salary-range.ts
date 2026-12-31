/** "2000 a 2800", "desde 2000" or "hasta 2800". Empty without any of them. */
export function salaryRange(
  min: number | null | undefined,
  max: number | null | undefined,
): string {
  if (min && max) return min === max ? String(min) : `${min} a ${max}`;
  if (min) return `desde ${min}`;
  return max ? `hasta ${max}` : '';
}
