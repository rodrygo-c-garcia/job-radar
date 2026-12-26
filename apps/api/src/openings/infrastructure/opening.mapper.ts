import type { StoredOpening } from '../application/opening-reader.js';
import type { Opening } from '../domain/opening.js';
import type { OpeningEntity } from './opening.entity.js';

/** A row to write. The database gives the id. */
export type OpeningRow = Omit<OpeningEntity, 'id'>;

export function toRow(opening: Opening): OpeningRow {
  return {
    sourceId: opening.sourceId,
    externalId: opening.externalId,
    title: opening.title,
    company: opening.company,
    location: opening.location,
    country: opening.country,
    remote: opening.remote,
    description: opening.description,
    postedAt: opening.postedAt,
    closesAt: opening.closesAt,
    url: opening.url,
    topic: opening.topic,
    acceptedPlace: opening.acceptedPlace,
    firstSeenAt: opening.firstSeenAt,
    closedAt: opening.closedAt,
  };
}

export function toOpening(entity: OpeningEntity): Opening {
  return {
    sourceId: entity.sourceId,
    externalId: entity.externalId,
    title: entity.title,
    company: entity.company,
    location: entity.location,
    country: entity.country,
    remote: entity.remote,
    description: entity.description,
    postedAt: entity.postedAt,
    closesAt: entity.closesAt,
    url: entity.url,
    topic: entity.topic,
    acceptedPlace: entity.acceptedPlace,
    firstSeenAt: entity.firstSeenAt,
    closedAt: entity.closedAt,
  };
}

/** The opening with its database id, only to read it. */
export function toStoredOpening(entity: OpeningEntity): StoredOpening {
  return { id: entity.id, ...toOpening(entity) };
}
