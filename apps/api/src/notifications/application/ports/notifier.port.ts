import type { Alert } from '../../domain/alert.js';

/**
 * What happened with a message:
 * - `accepted`: the channel has it and will deliver it.
 * - `rejected`: it will never accept this message, because of its content.
 * - `failed`: nothing is wrong with the message, so it can be sent later. It
 *   is the network, the channel itself or its settings.
 */
export type Delivery =
  | { status: 'accepted' }
  | { status: 'rejected'; reason: string }
  | {
      status: 'failed';
      reason: string;
      /** How long the channel asked to wait. */
      retryAfterMs?: number;
    };

export const NOTIFIER = Symbol('NOTIFIER');

/** A channel that reaches the candidate, such as Telegram. */
export interface Notifier {
  /**
   * A problem of the channel does not reject: the delivery tells it. A reason
   * goes to the log, so it never has a secret.
   */
  send(alert: Alert): Promise<Delivery>;
}
