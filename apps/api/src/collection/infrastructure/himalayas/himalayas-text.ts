import { htmlToText } from '../html-to-text.js';
import { salaryRange } from '../salary-range.js';
import type { HimalayasJob } from './himalayas-jobs.schema.js';

const PERIODS = new Map([
  ['hourly', 'por hora'],
  ['weekly', 'por semana'],
  ['fortnightly', 'por quincena'],
  ['monthly', 'por mes'],
  ['annual', 'por año'],
]);

/**
 * All that the site says of a job, which the AI reads as one plain text. The
 * lists are in order, because another text is read and paid again.
 */
export function textOf(job: HimalayasJob): string {
  const countries = job.locationRestrictions.toSorted().join(', ');
  const facts = [
    ['Nivel', job.seniority.toSorted().join(', ')],
    ['Contrato', job.employmentType],
    ['Modalidad', 'Remoto'],
    ['Salario', salaryOf(job)],
    ['Países que acepta', countries || 'todos'],
  ].flatMap(([label, value]) => (value ? `${label}: ${value}` : []));
  return [facts.join('\n'), htmlToText(job.description)]
    .filter(Boolean)
    .join('\n\n');
}

function salaryOf(job: HimalayasJob): string {
  const amount = salaryRange(job.minSalary, job.maxSalary);
  if (!amount) return '';
  const period = PERIODS.get(job.salaryPeriod) ?? job.salaryPeriod;
  return [amount, job.currency, period].filter(Boolean).join(' ');
}
