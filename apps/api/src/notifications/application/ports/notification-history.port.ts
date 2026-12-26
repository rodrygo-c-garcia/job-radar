import type { NotifiedIncident } from '../../domain/source-alerts.js';

export interface OpeningNotification {
  openingId: number;
  /**
   * Whatever it is, the opening is not sent again:
   * - `accepted`: a message with it was sent.
   * - `rejected`: the channel refused its message, so nobody saw it.
   * - `repeated`: without a message, because a twin was already notified.
   */
  status: 'accepted' | 'rejected' | 'repeated';
  createdAt: Date;
}

/** One for each source of a message. */
export interface SourceNotification extends NotifiedIncident {
  createdAt: Date;
}

export const NOTIFICATION_HISTORY = Symbol('NOTIFICATION_HISTORY');

/** What was already notified. */
export interface NotificationHistory {
  /** The status of each one, by the id of the opening. */
  findNotifiedOpenings(): Promise<Map<number, OpeningNotification['status']>>;

  /**
   * All of them or none. One that is already saved stays as it is, so it is
   * safe to save again after an error.
   */
  saveOpenings(notifications: readonly OpeningNotification[]): Promise<void>;

  findSourceNotifications(): Promise<NotifiedIncident[]>;

  /** With the same rules as `saveOpenings`. */
  saveSources(notifications: readonly SourceNotification[]): Promise<void>;
}
