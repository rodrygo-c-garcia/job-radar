import type { Alert } from '../../domain/alert.js';

/** Gets the news of the alerts as they happen. */
export interface AlertReporter {
  accepted(alert: Alert): void;

  rejected(alert: Alert, reason: string): void;

  /** Not sent: another source has the same job and it was already notified. */
  repeated(openingId: number, notifiedId: number): void;

  /** No message can be sent now. Told once, until the problem changes. */
  failed(reason: string): void;
}
