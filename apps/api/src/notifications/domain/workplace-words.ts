/** How and from where a job can be done, as the analysis says it. */
export interface MatchWorkplace {
  mode: 'remote' | 'hybrid' | 'on-site' | 'unknown';
  fromBolivia: 'yes' | 'no' | 'unknown';
}

/** The place of a job of another country, without repeating any part. */
export interface AbroadPlace {
  /** As published, and empty when it adds nothing. */
  place: string;
  /** In Spanish. Null when it is already said. */
  country: string | null;
  /** The name of the region. Null when it is already said, or for one country. */
  region: string | null;
  /** Whether the posting says it, without its analysis. */
  isRemote: boolean;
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

/** "Santiago, Chile, Remoto" or "Remoto, LATAM". */
export function abroadInWords(
  { place, country, region, isRemote }: AbroadPlace,
  workplace: MatchWorkplace | null,
): string {
  const isKnown = workplace !== null && workplace.mode !== 'unknown';
  const whole = placeInWords(
    joinParts([place, country]),
    isKnown || !isRemote
      ? workplace
      : { mode: 'remote', fromBolivia: 'unknown' },
  );
  return joinParts([whole, region]);
}

function joinParts(parts: readonly (string | null)[]): string {
  return parts.filter((part) => part?.trim()).join(', ');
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
