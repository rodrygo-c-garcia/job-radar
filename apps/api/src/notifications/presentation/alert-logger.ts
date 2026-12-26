import type { Logger } from '@nestjs/common';
import type { AlertReporter } from '../application/alert-reporter.js';
import type { Alert } from '../domain/alert.js';
import type { SourceAlert } from '../domain/source-alerts.js';

/** Writes the alerts to the log, one line per message. */
export class AlertLogger implements AlertReporter {
  constructor(
    private readonly logger: Pick<Logger, 'log' | 'warn' | 'error'>,
  ) {}

  accepted(alert: Alert): void {
    this.logger.log(`Alert sent: ${describe(alert)}`);
  }

  rejected(alert: Alert, reason: string): void {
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
function describe(alert: Alert): string {
  switch (alert.kind) {
    case 'opening':
      return `opening ${alert.openings[0].id}`;
    case 'summary': {
      const ids = alert.openings.map(({ id }) => id).join(', ');
      return `summary of ${alert.openings.length} openings (${ids})`;
    }
    case 'source-down':
      return `sources down (${sourceIds(alert)})`;
    case 'source-recovered':
      return `sources recovered (${sourceIds(alert)})`;
  }
}

function sourceIds({ sources }: SourceAlert): string {
  return sources.map(({ sourceId }) => sourceId).join(', ');
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}
