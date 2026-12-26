import type { OpeningAlert } from './opening-alerts.js';
import type { SourceAlert } from './source-alerts.js';

/** The content of one message, of any kind. */
export type Alert = OpeningAlert | SourceAlert;
