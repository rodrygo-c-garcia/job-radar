import type { OpeningAlert } from '../domain/opening-alerts.js';

/** Gets the news of the alerts as they happen. */
export interface AlertReporter {
  accepted(alert: OpeningAlert): void;

  rejected(alert: OpeningAlert, reason: string): void;

  /** No message can be sent now. Told once, until the problem changes. */
  failed(reason: string): void;
}
