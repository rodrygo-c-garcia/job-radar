import { hasAny, normalizeText } from './normalize-text.js';

/**
 * What a title says when the job is of a specialty that he does not have. No
 * job of these got 50 points. DevOps and cloud are not here: some did.
 */
const OTHER_SPECIALTIES = [
  // Data.
  'bi',
  'business intelligence',
  'data',
  'databricks',
  'datos',
  'dba',
  'etl',
  'machine learning',
  'mlops',
  'power bi',
  'prompt',
  'scientist',
  'snowflake',
  // Mobile.
  'android',
  'flutter',
  'ios',
  'mobile',
  'movil',
  // Platforms and languages.
  'appian',
  // "ASP.NET" and ".NET" without their punctuation.
  'aspnet',
  'net',
  'cobol',
  'creatio',
  'odoo',
  'oracle',
  'outsystems',
  'pega',
  'rpa',
  'salesforce',
  'visual basic',
  'wso2',
];

/** With one of these the job can be his, whatever else the title says. */
const HIS_WORDS = [
  'angular',
  'angularjs',
  'java',
  'javascript',
  'nest',
  'nestjs',
  'node',
  'nodejs',
  'react',
  'reactjs',
  'spring',
  'springboot',
  'typescript',
  'back end',
  'backend',
  'front end',
  'frontend',
  'full stack',
  'fullstack',
  'web',
  'lead',
  'leader',
  'lider',
  'sistemas',
  'software',
];

/**
 * Whether a job can be of what he does. Only its title says no, because a text
 * names many technologies that the job does not need. In doubt it is.
 */
export function isOfHisSpecialty({ title }: { title: string }): boolean {
  const words = normalizeText(title);
  return !hasAny(words, OTHER_SPECIALTIES) || hasAny(words, HIS_WORDS);
}
