/** How and from where a job can be done, as the analysis says it. */
export interface MatchWorkplace {
  mode: 'remote' | 'hybrid' | 'on-site' | 'unknown';
  fromBolivia: 'yes' | 'no' | 'unknown';
}

const MODES = {
  remote: { name: 'Remoto', said: /remot/i },
  hybrid: { name: 'Híbrido', said: /h[ií]brid|hybrid/i },
  'on-site': { name: 'Presencial', said: /presencial|on[- ]?site/i },
};

/** The place with the mode, when it is known and the place does not say it. */
export function placeInWords(
  city: string,
  workplace: MatchWorkplace | null,
): string {
  if (!workplace || workplace.mode === 'unknown') return city;
  const { name, said } = MODES[workplace.mode];
  if (!city.trim()) return name;
  return said.test(city) ? city : `${city}, ${name}`;
}

/** Why he cannot do it. An office is said first, wherever it is. */
export function awayInWords(
  city: string,
  workplace: MatchWorkplace | null,
): string {
  if (workplace?.mode !== 'hybrid' && workplace?.mode !== 'on-site') {
    return 'No se puede hacer desde Bolivia';
  }
  const place = MODES.remote.said.test(city) ? '' : city.trim();
  return place ? `Pide ir a la oficina en ${place}` : 'Pide ir a la oficina';
}
