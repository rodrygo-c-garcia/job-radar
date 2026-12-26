import type { JobSource } from '../application/ports/job-source.port.js';
import { EVALUAR_COMPANIES } from './evaluar/evaluar-companies.js';
import { EvaluarSource } from './evaluar/evaluar-source.js';
import {
  type TrabajitoDependencies,
  TrabajitoSource,
} from './trabajito/trabajito-source.js';

/**
 * Every source the app collects, in the order it reads them. Trabajito goes
 * last, because it can take minutes.
 */
export function createJobSources(
  trabajito: TrabajitoDependencies,
): JobSource[] {
  return [
    ...EVALUAR_COMPANIES.map((company) => new EvaluarSource(company)),
    new TrabajitoSource(trabajito),
  ];
}
