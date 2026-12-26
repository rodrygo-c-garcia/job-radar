import type { Logger } from '@nestjs/common';
import type { AlertReporter } from '../application/alert-reporter.js';
import type { OpeningAlert } from '../domain/opening-alerts.js';

/** Writes the alerts to the log, one line per message. */
export class AlertLogger implements AlertReporter {
  constructor(
    private readonly logger: Pick<Logger, 'log' | 'warn' | 'error'>,
  ) {}

  accepted(alert: OpeningAlert): void {
    this.logger.log(`Alert sent: ${describe(alert)}`);
  }

  rejected(alert: OpeningAlert, reason: string): void {
    this.logger.error(
      `Alert rejected and not sent again: ${describe(alert)}. ${oneLine(reason)}`,
    );
  }

  failed(reason: string): void {
    this.logger.warn(
      `The alerts wait and are tried again every minute. ${oneLine(reason)}`,
    );
  }
}

/** With the ids, to find the openings with `GET /openings/:id`. */
function describe({ kind, openings }: OpeningAlert): string {
  const ids = openings.map(({ id }) => id).join(', ');
  return kind === 'opening'
    ? `opening ${ids}`
    : `summary of ${openings.length} openings (${ids})`;
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}
