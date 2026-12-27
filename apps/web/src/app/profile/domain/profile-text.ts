import { dayAndHourText } from '../../shared/domain/la-paz-time';
import { toPlain } from '../../shared/domain/plain-text';
import type { CandidateProfile } from './candidate-profile';
import { signOf, toWords } from '../../shared/domain/technologies';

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

/** What he can do, from the best to the least. */
export interface Skills {
  main: string[];
  /** Without the empty ones. */
  others: SkillList[];
  /** Ways of working, which are not technologies. */
  practices: string[];
}

export type FactKind =
  'target' | 'place' | 'modality' | 'years' | 'degree' | 'language';

export interface Fact {
  kind: FactKind;
  name: string;
  value: string;
}

const decimal = new Intl.NumberFormat('es', { maximumFractionDigits: 1 });

export function skillLists(profile: CandidateProfile): Skills {
  const { strong, alsoUsed, familiarOnly } = profile;
  const onlyInCv = newInCv(profile);
  return {
    main: strong.filter(isTechnology),
    others: [
      { title: 'También usaste', names: alsoUsed },
      { title: 'Además, en tu CV', names: onlyInCv },
      { title: 'Conocés por arriba', names: familiarOnly },
    ]
      .map(({ title, names }) => ({ title, names: names.filter(isTechnology) }))
      .filter(({ names }) => names.length > 0),
    practices: [...strong, ...alsoUsed, ...onlyInCv, ...familiarOnly].filter(
      (name) => !isTechnology(name),
    ),
  };
}

/** The names of the CV that no other list, nor another of them, already says. */
function newInCv({
  strong,
  alsoUsed,
  familiarOnly,
  domain,
  notConfirmed,
  skills,
}: CandidateProfile): string[] {
  const listed = [
    ...strong,
    ...alsoUsed,
    ...familiarOnly,
    ...domain,
    ...notConfirmed,
  ];
  const known = new Set(listed.map(toWords));
  const names: string[] = [];
  for (const name of skills.flatMap((group) => group.names)) {
    if (known.has(toWords(name))) continue;
    known.add(toWords(name));
    names.push(name);
  }
  return names.filter(
    (name) => ![...listed, ...names].some((other) => isRepeated(name, other)),
  );
}

/**
 * "JUnit 5" says nothing new next to "JUnit". "Spring Boot" does next to
 * "Spring", because it has a logo of its own: it is another technology.
 */
function isRepeated(name: string, other: string): boolean {
  if (toWords(name) === toWords(other)) return false;
  const words = toWords(name).split(' ');
  const { logo } = signOf(name);
  return (
    toWords(other)
      .split(' ')
      .every((word) => words.includes(word)) &&
    (logo === null || logo === signOf(other).logo)
  );
}

/** What he looks for, and what he offers for it. */
export function searchFacts(profile: CandidateProfile): Fact[] {
  const facts: Fact[] = [
    { kind: 'target', name: 'Puesto', value: profile.target },
    { kind: 'place', name: 'Dónde', value: profile.cities.join(', ') },
    {
      kind: 'modality',
      name: 'Modalidad',
      value: profile.modalities.map(modalityText).join(', '),
    },
    {
      kind: 'years',
      name: 'Experiencia',
      value: yearsText(profile.yearsOfExperience),
    },
    { kind: 'degree', name: 'Estudios', value: profile.degree },
    { kind: 'language', name: 'Español', value: profile.languages.spanish },
    { kind: 'language', name: 'Inglés', value: profile.languages.english },
  ];
  return facts.filter(({ value }) => value !== '');
}

/** Whether a job goes on, from dates written by hand. */
export function isCurrent(dates: string): boolean {
  return /\b(hoy|actual(idad|mente)?|presente?|now|current)\b/i.test(dates);
}

/** The address of a case in the portfolio, or null without one to visit. */
export function caseLink(
  urls: Readonly<Record<string, string>> | undefined,
  id: string,
): string | null {
  if (!urls || !Object.hasOwn(urls, id)) return null;
  const url = URL.parse(urls[id] ?? '');
  return url && /^https?:$/.test(url.protocol) ? url.href : null;
}

/** "JPA/Hibernate" can go on in another line after its bar, and not anywhere. */
export function breakable(name: string): string {
  return name.replaceAll('/', '/\u200B');
}

/** Whether people use a project, from a state written by hand. */
export function isLive(status: string): boolean {
  return /^(en produccion|desplegad[ao])\b/.test(toPlain(status.trim()));
}

/** The API reads the files when it starts, not when they are edited. */
export function loadedText(loadedAt: string, now: Date): string {
  return `Cargado ${dayAndHourText(new Date(loadedAt), now)}`;
}

function yearsText(years: number): string {
  if (years === 0) return 'Sin experiencia';
  return `${decimal.format(years)} ${years === 1 ? 'año' : 'años'}`;
}

function isTechnology(name: string): boolean {
  return signOf(name).kind !== 'practice';
}

function modalityText(name: string): string {
  return MODALITIES.get(name.toLowerCase()) ?? name;
}
