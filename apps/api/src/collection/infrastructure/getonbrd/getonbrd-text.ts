import { htmlToText } from '../html-to-text.js';
import type { GetOnBrdAttributes } from './getonbrd-jobs.schema.js';

const MODES = {
  fully_remote: 'Remoto',
  remote_local: 'Remoto',
  hybrid: 'Híbrido',
  no_remote: 'Presencial',
};

/** All that the site says of a job, which the AI reads as one plain text. */
export function textOf(job: GetOnBrdAttributes): string {
  const facts = [
    ['Nivel', job.seniority.data?.attributes.name],
    ['Jornada', job.modality.data?.attributes.name],
    ['Modalidad', MODES[job.remote_modality]],
    ['Países que acepta', acceptedOf(job)],
    ['Salario', salaryOf(job)],
    ['Etiquetas', namesOf(job.tags)],
  ].flatMap(([label, value]) => (value ? `${label}: ${value}` : []));
  const texts = [
    ['Requisitos', job.description],
    ['Funciones', job.functions],
    ['Deseable', job.desirable],
    ['Beneficios', job.benefits],
  ].flatMap(([label, html]) => {
    const text = htmlToText(html ?? '');
    return text ? `${label}\n${text}` : [];
  });
  return [facts.join('\n'), ...texts].join('\n\n');
}

function acceptedOf(job: GetOnBrdAttributes): string {
  switch (job.remote_modality) {
    case 'fully_remote':
      return 'todos';
    case 'remote_local':
      return [namesOf(job.location_regions), namesOf(job.location_tenants)]
        .filter(Boolean)
        .join(', ');
    default:
      return '';
  }
}

function salaryOf({ min_salary, max_salary }: GetOnBrdAttributes): string {
  const amount =
    min_salary && max_salary
      ? min_salary === max_salary
        ? min_salary
        : `${min_salary} a ${max_salary}`
      : min_salary
        ? `desde ${min_salary}`
        : max_salary && `hasta ${max_salary}`;
  return amount ? `${amount} USD por mes` : '';
}

function namesOf({ data }: GetOnBrdAttributes['tags']): string {
  return data.map(({ attributes }) => attributes.name).join(', ');
}
