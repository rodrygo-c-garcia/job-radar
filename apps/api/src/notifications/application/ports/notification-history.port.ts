import type { NotifiedIncident } from '../../domain/source-alerts.js';

export interface OpeningNotification {
  openingId: number;
  /**
   * Whatever it is, the opening is not sent again:
   * - `accepted`: a message with it was sent.
   * - `rejected`: the channel refused its message, so nobody saw it.
   * - `repeated`: without a message, because a twin was already notified.
   * - `left-out`: it did not fit in the messages of its summary, so nobody saw
   *   it either.
   */
  status: 'accepted' | 'rejected' | 'repeated' | 'left-out';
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

  /** When the first one of any opening was saved. Null without any. */
  findFirstTime(): Promise<Date | null>;

  /**
   * All of them or none. One that is already saved stays as it is, so it is
   * safe to save again after an error.
   */
  saveOpenings(notifications: readonly OpeningNotification[]): Promise<void>;

  findSourceNotifications(): Promise<NotifiedIncident[]>;

  /** With the same rules as `saveOpenings`. */
  saveSources(notifications: readonly SourceNotification[]): Promise<void>;
}
