import type {
  ListedOpening,
  StoredOpening,
} from '../../application/ports/opening-reader.port.js';
import type { Opening } from '../../domain/opening.js';
import type { OpeningOrmEntity } from './opening.orm-entity.js';

/** A row to write. The database gives the id. */
export type OpeningRow = Omit<OpeningOrmEntity, 'id'>;

export function toRow(opening: Opening): OpeningRow {
  return {
    sourceId: opening.sourceId,
    externalId: opening.externalId,
    title: opening.title,
    company: opening.company,
    location: opening.location,
    country: opening.country,
    acceptedFrom: opening.acceptedFrom ?? null,
    remote: opening.remote,
    description: opening.description,
    postedAt: opening.postedAt ?? opening.firstSeenAt,
    hasPostedAt: opening.postedAt !== null,
    closesAt: opening.closesAt,
    url: opening.url,
    sourceUpdatedAt: opening.sourceUpdatedAt ?? null,
    topic: opening.topic,
    acceptedPlace: opening.acceptedPlace,
    firstSeenAt: opening.firstSeenAt,
    closedAt: opening.closedAt,
  };
}

export function toOpening(entity: OpeningOrmEntity): Opening {
  return {
    sourceId: entity.sourceId,
    externalId: entity.externalId,
    title: entity.title,
    company: entity.company,
    location: entity.location,
    country: entity.country,
    acceptedFrom: entity.acceptedFrom ?? undefined,
    remote: entity.remote,
    description: entity.description,
    postedAt: entity.hasPostedAt ? entity.postedAt : null,
    closesAt: entity.closesAt,
    url: entity.url,
    sourceUpdatedAt: entity.sourceUpdatedAt ?? undefined,
    topic: entity.topic,
    acceptedPlace: entity.acceptedPlace,
    firstSeenAt: entity.firstSeenAt,
    closedAt: entity.closedAt,
  };
}

/** A row read without its description. */
export type ListedOpeningRow = Omit<OpeningOrmEntity, 'description'>;

export function toListedOpening(row: ListedOpeningRow): ListedOpening {
  return {
    id: row.id,
    sourceId: row.sourceId,
    externalId: row.externalId,
    title: row.title,
    company: row.company,
    location: row.location,
    country: row.country,
    acceptedFrom: row.acceptedFrom ?? undefined,
    remote: row.remote,
    postedAt: row.hasPostedAt ? row.postedAt : null,
    closesAt: row.closesAt,
    url: row.url,
    sourceUpdatedAt: row.sourceUpdatedAt ?? undefined,
    topic: row.topic,
    acceptedPlace: row.acceptedPlace,
    firstSeenAt: row.firstSeenAt,
    closedAt: row.closedAt,
  };
}

/** The opening with its database id, only to read it. */
export function toStoredOpening(entity: OpeningOrmEntity): StoredOpening {
  return { id: entity.id, ...toOpening(entity) };
}
