/** What the AI reads of an opening. */
export interface OpeningContent {
  title: string;
  company: string;
  /** As published. */
  location: string;
  remote: boolean;
  description: string;
}

/**
 * The same text for the same content. Its hash is the version of the content,
 * so an edited posting is known as another one.
 */
export function serializeContent({
  title,
  company,
  location,
  remote,
  description,
}: OpeningContent): string {
  return JSON.stringify({ title, company, location, remote, description });
}
