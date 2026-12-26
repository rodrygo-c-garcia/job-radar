import type { NotifiedIncident } from '../domain/source-alerts.js';

export interface OpeningNotification {
  openingId: number;
  /** A rejected one is kept too, so it is not sent again. */
  status: 'accepted' | 'rejected';
  createdAt: Date;
}

/** One for each source of a message. */
export interface SourceNotification extends NotifiedIncident {
  createdAt: Date;
}

/** What was already notified. */
export interface NotificationHistory {
  findNotifiedOpenings(): Promise<Set<number>>;

  /**
   * All of them or none. One that is already saved stays as it is, so it is
   * safe to save again after an error.
   */
  saveOpenings(notifications: readonly OpeningNotification[]): Promise<void>;

  findSourceNotifications(): Promise<NotifiedIncident[]>;

  /** With the same rules as `saveOpenings`. */
  saveSources(notifications: readonly SourceNotification[]): Promise<void>;
}
