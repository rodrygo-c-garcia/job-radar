import { dayAndHourText } from '../../shared/domain/la-paz-time';
import type { CandidateProfile } from './candidate-profile';

export interface SkillList {
  title: string;
  names: string[];
}

/** The profile is written by hand, and these are common in English. */
const MODALITIES = new Map([
  ['on-site', 'Presencial'],
  ['hybrid', 'Híbrido'],
  ['remote', 'Remoto'],
]);

export interface Fact {
  name: string;
  value: string;
}

const decimal = new Intl.NumberFormat('es', { maximumFractionDigits: 1 });

/** What he can do, from the best to the least. Without the empty lists. */
export function skillLists(profile: CandidateProfile): SkillList[] {
  const { strong, alsoUsed, familiarOnly, domain, skills } = profile;
  const known = new Set(
    [...strong, ...alsoUsed, ...familiarOnly, ...domain].map(toKey),
  );
  const onlyInCv = skills
    .flatMap(({ names }) => names)
    .filter((name) => {
      const isKnown = known.has(toKey(name));
      known.add(toKey(name));
      return !isKnown;
    });
  return [
    { title: 'Lo que más usás', names: strong },
    { title: 'También usaste', names: alsoUsed },
    { title: 'Además, en tu CV', names: onlyInCv },
    { title: 'Conocés por arriba', names: familiarOnly },
    { title: 'Rubros en los que trabajaste', names: domain },
  ].filter(({ names }) => names.length > 0);
}

/** What he looks for, and what he offers for it. */
export function searchFacts(profile: CandidateProfile): Fact[] {
  return [
    { name: 'Puesto', value: profile.target },
    { name: 'Dónde', value: profile.cities.join(', ') },
    {
      name: 'Modalidad',
      value: profile.modalities.map(modalityText).join(', '),
    },
    { name: 'Experiencia', value: yearsText(profile.yearsOfExperience) },
    { name: 'Estudios', value: profile.degree },
    { name: 'Español', value: profile.languages.spanish },
    { name: 'Inglés', value: profile.languages.english },
  ].filter(({ value }) => value !== '');
}

/** The API reads the files when it starts, not when they are edited. */
export function loadedText(loadedAt: string, now: Date): string {
  return `Cargado ${dayAndHourText(new Date(loadedAt), now)}`;
}

function yearsText(years: number): string {
  if (years === 0) return 'Sin experiencia';
  return `${decimal.format(years)} ${years === 1 ? 'año' : 'años'}`;
}

function toKey(name: string): string {
  return name.toLowerCase();
}

function modalityText(name: string): string {
  return MODALITIES.get(name.toLowerCase()) ?? name;
}
