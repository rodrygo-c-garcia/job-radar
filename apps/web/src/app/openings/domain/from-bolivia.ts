import { countryName, HOME, namesInWords } from '../../shared/domain/countries';
import { SCORE_RULES } from '../../shared/domain/score-rules';
import { brakeText, isInOffice, PLACE_BRAKE } from './brakes';
import type { Job, Opening } from './opening';
import { countriesToName } from './place';
import { siteName } from './site';

/** Whether somebody in Bolivia can take a job of another country. */
export interface FromBolivia {
  kind: 'yes' | 'no' | 'unknown';
  answer: string;
  /** The words of the posting. Empty when there are none. */
  quote: string;
  /** Who says it, or what it does to the score. It can be empty. */
  note: string;
}

type AskedJob = Pick<Job, 'opening' | 'match'>;

const LIMIT_NOTE = `Por eso el puntaje tiene un tope de ${SCORE_RULES.brakes[PLACE_BRAKE]} puntos.`;

/**
 * What the site says as data goes before what the AI understood, but not before
 * an office where he must go. Null for a job
 * of Bolivia, and when nobody read it yet.
 */
export function fromBolivia(job: AskedJob): FromBolivia | null {
  const { opening, match } = job;
  const workplace = match?.workplace ?? null;
  if (opening.country === HOME) return null;
  // An office in another country, although the site says that it is for all.
  if (opening.acceptsBolivia === 'no' || isAwayOffice(job)) return sayNo(job);
  if (opening.acceptsBolivia === 'yes') return sayYes(job);
  if (!workplace) return null;
  if (workplace.fromBolivia === 'no') return sayNo(job);
  if (workplace.fromBolivia === 'yes') return sayYes(job);
  return {
    kind: 'unknown',
    answer: 'El aviso no lo aclara: preguntalo antes de postular',
    quote: workplace.evidence,
    note: [
      workplace.mode === 'remote' && 'Solo dice que el trabajo es remoto.',
      'Por eso el lugar no le pone un tope al puntaje.',
    ]
      .filter(Boolean)
      .join(' '),
  };
}

/** Never with the words of an AI that understood another thing. */
function sayYes({ opening, match }: AskedJob): FromBolivia {
  const { workplace } = match ?? {};
  const quote = workplace?.fromBolivia === 'yes' ? workplace.evidence : '';
  if (quote) {
    return { kind: 'yes', answer: 'Sí, lo dice el aviso', quote, note: '' };
  }
  return {
    kind: 'yes',
    answer: 'Sí, podés postular',
    quote: '',
    note:
      opening.acceptsBolivia === 'yes'
        ? `Lo dice ${siteName(opening.url)}.`
        : 'Así lo entendió la IA al leer el aviso.',
  };
}

function sayNo(job: AskedJob): FromBolivia {
  const { opening, match } = job;
  const workplace = match?.workplace ?? null;
  const office =
    workplace && isInOffice(workplace)
      ? brakeText(PLACE_BRAKE, { ...opening, workplace })
      : null;
  const isSaidByAi = workplace?.fromBolivia === 'no' || isAwayOffice(job);
  return {
    kind: 'no',
    answer: office
      ? `No, ${office.charAt(0).toLowerCase()}${office.slice(1)}`
      : `No, piden vivir en ${countriesInWords(opening)}`,
    quote: isSaidByAi ? (workplace?.evidence ?? '') : '',
    note: isSaidByAi ? LIMIT_NOTE : '',
  };
}

/**
 * By the rule of the API, and not by its limit, which is not there when the
 * score is already lower.
 */
function isAwayOffice({ opening, match }: AskedJob): boolean {
  return (
    isInOffice(match?.workplace ?? null) && opening.acceptedCities.length === 0
  );
}

function countriesInWords(opening: Opening): string {
  const names = countriesToName(opening).flatMap(
    (code) => countryName(code) ?? [],
  );
  return namesInWords(names, 'o') || 'otro país';
}
