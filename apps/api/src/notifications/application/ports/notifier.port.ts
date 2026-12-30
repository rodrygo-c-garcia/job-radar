import type { Alert } from '../../domain/alert.js';

/**
 * What happened with a message:
 * - `accepted`: the channel has it and will deliver it.
 * - `rejected`: it will never accept this message, because of its content.
 * - `failed`: nothing is wrong with the message, so it can be sent later. It
 *   is the network, the channel itself or its settings.
 *
 * Only the channel knows how much fits in a message. `leftOut` has the openings
 * of a summary that were not in it, by the id of the first one of each job.
 * Without it, the message had them all.
 */
export type Delivery =
  | { status: 'accepted'; leftOut?: readonly number[] }
  | { status: 'rejected'; reason: string; leftOut?: readonly number[] }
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
