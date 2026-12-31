/** The model of the AI as people write it, from its id in the API of its brand. */
export function modelName(id: string): string {
  return id
    .slice(id.lastIndexOf('/') + 1)
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
