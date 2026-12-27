import type { GroupName } from '../../shared/domain/score-rules';

/** Used where a part of a score is drawn, always with the same tone. */
export function toneOf(name: string): string {
  return isKnownGroup(name) ? `var(--tone-${name})` : 'var(--mute)';
}

export interface GroupWords {
  label: string;
  /** What it is, in a few words. */
  meaning: string;
  /** As the end of "Este aviso no…", when the posting does not mention it. */
  absence: string;
}

/** The parts of a score, in the order of the bar. */
export const GROUP_WORDS: Record<GroupName, GroupWords> = {
  technologies: {
    label: 'Tecnologías obligatorias',
    meaning: 'Las que el aviso exige sí o sí',
    absence: 'exige ninguna tecnología',
  },
  experience: {
    label: 'Años y nivel',
    meaning: 'Tu experiencia contra la que piden',
    absence: 'dice cuántos años piden',
  },
  role: {
    label: 'Tipo de puesto',
    meaning: 'Si es de backend o full stack',
    absence: 'dice qué puesto es',
  },
  desirable: {
    label: 'Deseables',
    meaning: 'Lo que suma, pero no exigen',
    absence: 'nombra cosas deseables',
  },
  conditions: {
    label: 'Condiciones',
    meaning: 'Título, idiomas y otros requisitos',
    absence: 'pide otras condiciones',
  },
};

export const GROUP_NAMES = Object.keys(GROUP_WORDS) as GroupName[];

/** The API can add groups that the panel does not know yet. */
export function isKnownGroup(name: string): name is GroupName {
  return Object.hasOwn(GROUP_WORDS, name);
}
