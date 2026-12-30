import { countryName, HOME } from '../../shared/domain/countries';
import type { Source } from './source';

/** In the order of the page. */
export const SECTIONS = [
  { id: 'bolivia', title: 'De Bolivia' },
  { id: 'otros', title: 'De otros países' },
] as const;

export type SectionId = (typeof SECTIONS)[number]['id'];

export function sectionOf({ country }: Source): SectionId {
  return country === HOME ? 'bolivia' : 'otros';
}

/** What a section has. `fits` is null when it is not known. */
export function sectionText(sites: number, fits: number | null): string {
  const all = `${sites} ${sites === 1 ? 'sitio' : 'sitios'}`;
  if (fits === null) return all;
  if (fits > 1) return `${all}, ${fits} vacantes encajan con tu CV`;
  return `${all}, ${fits === 0 ? 'ninguna' : 1} vacante encaja con tu CV`;
}

/** Null for a site of Bolivia, whose section says it. */
export function countryText({ country }: Source): string | null {
  if (country === HOME) return null;
  return (country && countryName(country)) ?? 'Varios países';
}
