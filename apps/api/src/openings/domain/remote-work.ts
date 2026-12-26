import { splitSentences } from './normalize-text.js';

export interface RemoteWorkText {
  title: string;
  description: string;
  /** City or place, as published. */
  location: string;
  /** Remote flag of the source. */
  remote: boolean;
}

// Every word is in lower case and without accents.

/** They always talk about the job, without another word. */
const REMOTE_JOB_PHRASES = [
  'teletrabajo',
  'home office',
  'trabajo a distancia',
  'trabajo desde casa',
  'work from home',
];

/** They say something only together with what is remote. */
const REMOTE_WORDS = new Set(
  'remoto remota remotamente remote remotely'.split(' '),
);

/** Some days at the office. The same: only together with what is hybrid. */
const HYBRID_WORDS = new Set(
  'hibrido hibrida hybrid semipresencial'.split(' '),
);

/** "Hybrid cloud" and "hybrid apps" are what the job is about. */
const HYBRID_THINGS = new Set(
  (
    'cloud mobile app apps application applications infrastructure ' +
    'environment environments aplicacion infraestructura entorno'
  ).split(' '),
);

/** "Remoto o híbrido": it can be remote. */
const REMOTE_OPTION =
  /\b(?:remot[oae]|remotely) (?:o|or) (?:hibrid[oa]|hybrid)\b|\b(?:hibrid[oa]|hybrid) (?:o|or) remot[oae]\b/;

const AT_HOME = '(?:home office|teletrabajo|remot[oae]|remotely|remotamente)';
/** Five is the whole week, and more than that are other days, as holidays. */
const SOME = '(?:1|2|3|4|un|uno|dos|tres|cuatro|one|two|three|four)';
const DAYS = '(?:dias?|days?)';
/** All that can be between the days and the place: "2 días a la semana en". */
const DAYS_LINK =
  '(?: (?:de|en|desde|a|la|al|por|semana|semanales|trabajo|of|in|at|from|the|per|week|working|work))*';
/**
 * "Dos días de home office" or "remoto 2 días por semana". Only what is written
 * like this: in doubt the source decides, because losing a remote job is worse
 * than one alert too many.
 */
const SOME_DAYS = new RegExp(
  `\\b${SOME} ${DAYS}${DAYS_LINK} (?:${AT_HOME}|oficina|oficinas|office)\\b|` +
    `\\b${AT_HOME}(?: (?:solo|only|con|with))? ${SOME} ${DAYS} ` +
    '(?:a la semana|por semana|semanales|per week|a week|each week)\\b',
);

/** "Trabajo remoto" describes the job. */
const JOB_WORDS = new Set(
  (
    'trabajo trabajar trabajaras modalidad puesto cargo empleo posicion vacante ' +
    'jornada esquema job work working position role'
  ).split(' '),
);

/** "Soporte remoto" describes a task or a thing, not the job. */
const TASK_WORDS = new Set(
  (
    'soporte asistencia atencion acceso escritorio monitoreo control agencia ' +
    'agencias sucursal sucursales zona zonas equipo servidor nube vehiculo ' +
    'support access desktop'
  ).split(' '),
);

/** "100% remoto" describes the job, unless a task word comes before. */
const FULLY_WORDS = new Set('100 totalmente completamente fully'.split(' '));

/** They can stand between the job and the remote word: "es de forma remota". */
const LINK_WORDS = new Set([
  ...', a de en es forma manera modo o presencial sera un una y is or'.split(
    ' ',
  ),
  ...FULLY_WORDS,
  ...REMOTE_WORDS,
  ...HYBRID_WORDS,
]);

const DENIAL_WORDS = new Set('no ni sin not'.split(' '));
/** Enough for "no ofrecemos la opción de trabajo remoto". */
const DENIAL_REACH = 6;

/**
 * Whether the source or the text says that the job is fully remote. A hybrid
 * one is not, also when its source says that it is remote: it asks to go to an
 * office some days.
 */
export function isRemoteWork(opening: RemoteWorkText): boolean {
  const description = splitSentences(opening.description);
  // A label such as "DESARROLLADOR JAVA (REMOTO)" needs no job word.
  const labels = [opening.title, opening.location].flatMap(splitSentences);
  const isHybrid =
    description.some((words) => saysHybrid(words)) ||
    labels.some((words) => saysHybrid(words, { isLabel: true }));
  if (isHybrid) return false;
  return (
    opening.remote ||
    description.some((words) => saysRemote(words)) ||
    labels.some((words) => saysRemote(words, { isLabel: true }))
  );
}

function saysRemote(words: string[], { isLabel = false } = {}): boolean {
  return words.some((word, index) => {
    const saysIt =
      startsJobPhrase(words, index) ||
      (REMOTE_WORDS.has(word) && describesJob(words, index, isLabel));
    return saysIt && !isDenied(words, index);
  });
}

function saysHybrid(words: string[], { isLabel = false } = {}): boolean {
  const sentence = words.join(' ');
  if (REMOTE_OPTION.test(sentence)) return false;
  if (SOME_DAYS.test(sentence)) return saysRemote(words, { isLabel });
  return words.some(
    (word, index) =>
      HYBRID_WORDS.has(word) &&
      !HYBRID_THINGS.has(words[index + 1] ?? '') &&
      describesJob(words, index, isLabel) &&
      !isDenied(words, index),
  );
}

function startsJobPhrase(words: string[], index: number): boolean {
  const rest = words.slice(index).join(' ');
  return REMOTE_JOB_PHRASES.some((phrase) =>
    `${rest} `.startsWith(`${phrase} `),
  );
}

function describesJob(
  words: string[],
  index: number,
  isLabel: boolean,
): boolean {
  const before = words.slice(0, index);
  const subject = before.findLast((word) => !LINK_WORDS.has(word));
  const next = words[index + 1] ?? '';
  if (TASK_WORDS.has(subject ?? '') || TASK_WORDS.has(next)) return false;

  return (
    isLabel ||
    subject === undefined ||
    JOB_WORDS.has(subject) ||
    JOB_WORDS.has(next) ||
    FULLY_WORDS.has(before.at(-1) ?? '')
  );
}

function isDenied(words: string[], index: number): boolean {
  const idea = words.slice(words.lastIndexOf(',', index) + 1, index);
  return idea.slice(-DENIAL_REACH).some((word) => DENIAL_WORDS.has(word));
}
