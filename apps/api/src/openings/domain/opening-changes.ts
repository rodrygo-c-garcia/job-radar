import { isAcceptedLanguage } from './opening-language.js';
import { isAcceptedPlace } from './opening-place.js';
import { isOfHisSpecialty } from './opening-specialty.js';
import { classifyTopic } from './opening-topic.js';
import type { Opening, PublishedOpening } from './opening.js';

export interface SourceRead {
  sourceId: string;
  /** Every opening already kept for this source, open or closed. */
  stored: readonly Opening[];
  /** Every opening the source publishes now. A partial list closes the rest. */
  read: readonly PublishedOpening[];
  now: Date;
}

/**
 * Each opening is in one group at most. Only one that was already closed and
 * is still missing from the read is in none.
 */
export interface OpeningChanges {
  /** Seen for the first time. Already closed if its closing date has passed. */
  added: Opening[];
  /** Seen again, still open or still closed, even if nothing changed. */
  updated: Opening[];
  closed: Opening[];
  reopened: Opening[];
}

export function findOpeningChanges(source: SourceRead): OpeningChanges {
  const { sourceId, stored, read, now } = source;
  const changes: OpeningChanges = {
    added: [],
    updated: [],
    closed: [],
    reopened: [],
  };
  const storedById = byExternalId(stored);
  // A read can repeat an opening: the last one counts.
  const readById = byExternalId(read);

  for (const published of readById.values()) {
    const { language: _, category: __, ...kept } = published;
    const previous = storedById.get(published.externalId);
    const opening: Opening = {
      ...kept,
      // A source can say it only in some reads, as when it visits the page.
      postedAt: published.postedAt ?? previous?.postedAt ?? null,
      sourceId,
      topic: classifyTopic(published),
      acceptedPlace:
        isAcceptedPlace(published) &&
        isAcceptedLanguage(published) &&
        isOfHisSpecialty(published),
      firstSeenAt: previous?.firstSeenAt ?? now,
      closedAt: isExpired(published, now) ? (previous?.closedAt ?? now) : null,
    };
    changes[groupOf(previous, opening)].push(opening);
  }

  for (const opening of stored) {
    if (opening.closedAt === null && !readById.has(opening.externalId)) {
      changes.closed.push({ ...opening, closedAt: now });
    }
  }
  return changes;
}

function byExternalId<T extends PublishedOpening>(
  openings: readonly T[],
): Map<string, T> {
  return new Map(openings.map((opening) => [opening.externalId, opening]));
}

function isExpired({ closesAt }: PublishedOpening, now: Date): boolean {
  return closesAt !== null && closesAt.getTime() < now.getTime();
}

function groupOf(
  previous: Opening | undefined,
  current: Opening,
): keyof OpeningChanges {
  if (!previous) return 'added';
  const wasOpen = previous.closedAt === null;
  const isOpen = current.closedAt === null;
  if (wasOpen === isOpen) return 'updated';
  return isOpen ? 'reopened' : 'closed';
}
