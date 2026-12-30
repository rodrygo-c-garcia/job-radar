import type { Logger } from '@nestjs/common';
import type { AlertReporter } from '../application/ports/alert-reporter.port.js';
import type { Alert } from '../domain/alert.js';
import type { AlertedOpening } from '../domain/opening-alerts.js';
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

  leftOut(openingIds: readonly number[]): void {
    this.logger.warn(
      `Not told, and only in the panel: ${openingIds.length} openings did not fit (${openingIds.join(', ')})`,
    );
  }

  repeated(openingId: number, notifiedId: number): void {
    this.logger.log(
      `Alert not needed: opening ${openingId} is the same job as ${notifiedId}, already notified`,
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
      return `opening ${idsOf(alert.openings[0])}`;
    case 'summary': {
      const ids = alert.openings.map(idsOf).join(', ');
      return `summary of ${alert.openings.length} openings (${ids})`;
    }
    case 'source-down':
      return `sources down (${sourceIds(alert)})`;
    case 'source-recovered':
      return `sources recovered (${sourceIds(alert)})`;
  }
}

/** The openings of one job, as 7+9. */
function idsOf({ id, twins }: AlertedOpening): string {
  return [id, ...twins.map((twin) => twin.id)].join('+');
}

function sourceIds({ sources }: SourceAlert): string {
  return sources.map(({ sourceId }) => sourceId).join(', ');
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}
