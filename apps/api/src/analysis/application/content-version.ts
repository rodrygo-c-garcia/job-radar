import { createHash } from 'node:crypto';
import {
  serializeContent,
  type OpeningContent,
} from '../domain/opening-content.js';

/** SHA-256 of what the AI reads of an opening. */
export function contentVersionOf(content: OpeningContent): string {
  return createHash('sha256').update(serializeContent(content)).digest('hex');
}
