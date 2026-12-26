export interface OpeningNotification {
  openingId: number;
  /** A rejected one is kept too, so it is not sent again. */
  status: 'accepted' | 'rejected';
  createdAt: Date;
}

/** Which openings were already notified. */
export interface NotificationHistory {
  findNotifiedOpenings(): Promise<Set<number>>;

  /**
   * All of them or none. One that is already saved stays as it is, so it is
   * safe to save again after an error.
   */
  saveOpenings(notifications: readonly OpeningNotification[]): Promise<void>;
}
