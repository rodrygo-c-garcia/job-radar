import type { JobSource } from '../application/job-source.js';
import { EVALUAR_COMPANIES } from './evaluar/evaluar-companies.js';
import { EvaluarSource } from './evaluar/evaluar-source.js';

/** Every source the app collects, in the order it reads them. */
export function createJobSources(): JobSource[] {
  return EVALUAR_COMPANIES.map((company) => new EvaluarSource(company));
}
