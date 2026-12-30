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

/** "Trabajo remoto" describes the job. */
const JOB_WORDS = new Set(
  (
    'trabajo trabajar trabajaras modalidad puesto cargo empleo posicion vacante ' +
    'jornada esquema job work working position role mode modality'
  ).split(' '),
);

/** "Mode: Remote" is of the job, and the "remote mode" of a machine is not. */
const LABEL_WORDS = new Set('mode modality'.split(' '));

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
  // "Modalidad híbrida o remota". Alone it is not remote.
  ...'hibrido hibrida hybrid'.split(' '),
]);

const DENIAL_WORDS = new Set('no ni sin not'.split(' '));
/** Enough for "no ofrecemos la opción de trabajo remoto". */
const DENIAL_REACH = 6;

/** Whether the source or the text says that the job can be done remotely. */
export function isRemoteWork(opening: RemoteWorkText): boolean {
  return (
    opening.remote ||
    splitSentences(opening.description).some((words) => saysRemote(words)) ||
    // A label such as "DESARROLLADOR JAVA (REMOTO)" needs no job word.
    [opening.title, opening.location]
      .flatMap(splitSentences)
      .some((words) => saysRemote(words, { isLabel: true }))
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
    (JOB_WORDS.has(next) && !LABEL_WORDS.has(next)) ||
    FULLY_WORDS.has(before.at(-1) ?? '')
  );
}

function isDenied(words: string[], index: number): boolean {
  const idea = words.slice(words.lastIndexOf(',', index) + 1, index);
  return idea.slice(-DENIAL_REACH).some((word) => DENIAL_WORDS.has(word));
}
