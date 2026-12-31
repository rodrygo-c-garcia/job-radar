import type { JobSource } from '../application/ports/job-source.port.js';
import { AssureSoftSource } from './assuresoft/assuresoft-source.js';
import { ContablySource } from './contably/contably-source.js';
import { DatecSource } from './datec/datec-source.js';
import { EVALUAR_COMPANIES } from './evaluar/evaluar-companies.js';
import { EvaluarSource } from './evaluar/evaluar-source.js';
import { FRESHTEAM_COMPANIES } from './freshteam/freshteam-companies.js';
import { FreshteamSource } from './freshteam/freshteam-source.js';
import { GetOnBrdSource } from './getonbrd/getonbrd-source.js';
import { GREENHOUSE_COMPANIES } from './greenhouse/greenhouse-companies.js';
import { GreenhouseSource } from './greenhouse/greenhouse-source.js';
import { HimalayasSource } from './himalayas/himalayas-source.js';
import { IndattaSource } from './indatta/indatta-source.js';
import { RECRUITEE_COMPANIES } from './recruitee/recruitee-companies.js';
import { RecruiteeSource } from './recruitee/recruitee-source.js';
import { SalamancaSource } from './salamanca/salamanca-source.js';
import {
  type TrabajitoDependencies,
  TrabajitoSource,
} from './trabajito/trabajito-source.js';
import { WORKABLE_COMPANIES } from './workable/workable-companies.js';
import { WorkableSource } from './workable/workable-source.js';

/**
 * Every source the app collects, in the order it reads them. Trabajito goes
 * last, because it can take minutes.
 */
export function createJobSources(
  dependencies: TrabajitoDependencies,
): JobSource[] {
  return [
    ...EVALUAR_COMPANIES.map((company) => new EvaluarSource(company)),
    new AssureSoftSource(dependencies),
    ...WORKABLE_COMPANIES.map((company) => new WorkableSource(company)),
    ...FRESHTEAM_COMPANIES.map(
      (company) => new FreshteamSource(company, dependencies),
    ),
    new DatecSource(dependencies),
    new ContablySource(dependencies),
    ...GREENHOUSE_COMPANIES.map((company) => new GreenhouseSource(company)),
    ...RECRUITEE_COMPANIES.map((company) => new RecruiteeSource(company)),
    new SalamancaSource(dependencies),
    new IndattaSource(dependencies),
    new GetOnBrdSource(),
    new HimalayasSource(dependencies),
    new TrabajitoSource(dependencies),
  ];
}
