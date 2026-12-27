/** Who makes it: "Apache Kafka" is Kafka. */
const VENDORS = new Set(['apache', 'microsoft', 'hashicorp', 'amazon', 'aws']);

/** At the end of a name they do not make it another technology. */
const QUALIFIERS = new Set(
  'basico basica basic intermedio avanzado avanzada advanced core framework cache'.split(
    ' ',
  ),
);

/** As a part of a longer name, these say nothing about which technology it is. */
const GENERIC = new Set(
  (
    'basico basica basic intermedio avanzado avanzada advanced produccion ' +
    'production local cache nube cloud web api apis backend frontend server ' +
    'servidor framework core database datos pruebas testing desarrollo diseno ' +
    'arquitectura integracion integraciones despliegue despliegues monitoreo ' +
    'mensajeria colas automatizacion gestion uso manejo teoria curso cursos'
  ).split(' '),
);

const ALIASES = new Map([
  ['aspnet', 'asp net'],
  ['csharp', 'c#'],
  ['dotnet', 'net'],
  ['golang', 'go'],
  ['js', 'javascript'],
  ['k8s', 'kubernetes'],
  ['mssql', 'sql server'],
  ['postgres', 'postgresql'],
  ['ts', 'typescript'],
]);

/** One name, although it has a slash. */
const SLASH_NAMES = /\b(pl|ci|tcp|ui|ux|i|a)\/(sql|cd|ip|ux|ui|o|b)\b/gi;
const SEPARATORS = /[/,;&|]|\s\+\s/;
const LIST_SEPARATORS = /[/,;&|:()[\]]|\s\+\s|\s(?:y|e|and)\s/i;
const LOOSE_SEPARATORS =
  /[/,;&|:()[\]]|\s\+\s|\s(?:y|e|and|con|with|using|en|para)\s/i;

/** The most words of a name that is looked for inside a sentence. */
const MAX_NAME_WORDS = 5;

/** Names ready to be compared with others. */
export interface SkillNames {
  /** Each name, and the ones that a slash or a comma puts together. */
  exact: ReadonlySet<string>;
  /** Also its parts, such as "s3" in "AWS (S3)" or "redis" in "Caché con Redis". */
  loose: ReadonlySet<string>;
}

/** The names of a text such as "Java, AWS (S3, SQS) y Docker.". */
export function splitNames(text: string): string[] {
  return text
    .replace(/\.\s*$/, '')
    .split(/[,;](?![^(]*\))|\s+(?:y|e|and)\s+(?![^(]*\))/)
    .map((name) => name.trim())
    .filter(Boolean);
}

export function readNames(names: readonly string[]): SkillNames {
  return {
    exact: new Set(names.flatMap(exactKeys)),
    loose: new Set(
      names.flatMap((name) => [nameKey(name), ...looseKeys(name)]),
    ),
  };
}

/** Without the names of another list, however they are written. */
export function withoutNames(
  names: SkillNames,
  { exact }: SkillNames,
): SkillNames {
  return {
    exact: new Set([...names.exact].filter((key) => !exact.has(key))),
    loose: new Set([...names.loose].filter((key) => !exact.has(compact(key)))),
  };
}

export function isOneOf(name: string, { exact }: SkillNames): boolean {
  return exactKeys(name).some((key) => exact.has(key));
}

/**
 * Whether a part of the name is one of the entries or a longer name with one,
 * as "Apache Kafka" or "Kafka Streams" for "Kafka", and `proven` does not have
 * that part. A shorter name matches only without what does not change it: React
 * is not React Native, but Kafka is Apache Kafka.
 */
export function isRelatedTo(
  name: string,
  entries: SkillNames,
  proven: SkillNames,
): boolean {
  return partsOf(name).some((part) => {
    const words = ` ${nameKey(part)} `;
    return (
      [...entries.loose].some((key) => words.includes(` ${key} `)) &&
      ![nameKey(part), ...formsOf(part)].some((key) => proven.loose.has(key))
    );
  });
}

/**
 * The technologies of an entry such as "Búsqueda con Elasticsearch" or "AWS (S3,
 * SQS)", without the ordinary words that say what they are used for.
 */
export function technologiesOf(entry: string): string[] {
  const names = joinSlashNames(entry)
    .split(LIST_SEPARATORS)
    .map((part) => part.split(/\s(?:con|with|using|en)\s/i).at(-1) ?? '')
    .map((part) => part.split(/\spara\s/i)[0]?.trim() ?? '')
    .filter(nameKey);
  return names.length > 1
    ? names.filter((name) => !GENERIC.has(nameKey(name)))
    : names;
}

/** Whether two names are the same one, whatever their version or level. */
export function isSameTechnology(name: string, { loose }: SkillNames): boolean {
  return formsOf(name).some((form) => loose.has(form));
}

/**
 * Whether a sentence such as "Conocimientos de Spring" has one of the names,
 * and not only inside a longer one of `known`, as "Spring Boot".
 */
export function isNamedIn(
  sentence: string,
  names: SkillNames,
  known: SkillNames = readNames([]),
): boolean {
  return partsOf(sentence).some((part) => {
    const words = nameKey(part).split(' ');
    const knownPlaces = placesOf(known, words);
    return placesOf(names, words).some(
      ([start, end]) =>
        !knownPlaces.some(([from, to]) => from <= start && end <= to),
    );
  });
}

/** From which word to which one the names are, with or without their spaces. */
function placesOf(
  { loose }: SkillNames,
  words: readonly string[],
): [start: number, end: number][] {
  const keys = new Set([...loose].map((key) => key.replaceAll(' ', '')));
  return words.flatMap((_, start) =>
    words
      .slice(start, start + MAX_NAME_WORDS)
      .map((_word, index): [number, number] => [start, start + index + 1])
      .filter(([from, to]) => keys.has(words.slice(from, to).join(''))),
  );
}

/** Lower case words, the same for "Node.js", "NodeJS" and "Node JS". */
function nameKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\bangular[. -]?js\b/g, 'angularjs')
    .replace(/\b(asp)?net(?=core\b|\d)/g, '$1 net ')
    .replace(/\bc[ -]sharp\b/g, 'c#')
    .replace(/(?!(?:angularjs|de|con|en)\b)\b([a-z\d]{2,}?)[. -]?js\b/g, '$1')
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .trim()
    .split(' ')
    .map((word) => ALIASES.get(word) ?? word)
    .join(' ')
    .replace('amazon web services', 'aws');
}

function exactKeys(name: string): string[] {
  const parts = joinSlashNames(name)
    .replace(/\([^)]*\)/g, (brackets) => brackets.replace(/[/,;&|+]/g, ' '))
    .split(SEPARATORS);
  return [name, ...parts].map((part) => compact(nameKey(part))).filter(Boolean);
}

function looseKeys(name: string): string[] {
  return partsOf(name).flatMap(formsOf);
}

function partsOf(name: string): string[] {
  return joinSlashNames(name).split(LOOSE_SEPARATORS).filter(nameKey);
}

/** The key of a part, also without its maker, its version or its level. */
function formsOf(part: string): string[] {
  const words = nameKey(part).split(' ');
  const end = words.findLastIndex(
    (word) => !QUALIFIERS.has(word) && !/^v?\d+$/.test(word),
  );
  const plain = words.slice(0, Math.max(end, 0) + 1);
  return [words, plain, withoutVendor(words), withoutVendor(plain)]
    .map((form) => form.join(' '))
    .filter((form) => !GENERIC.has(form));
}

function withoutVendor(words: readonly string[]): string[] {
  const start = words.findIndex((word) => !VENDORS.has(word));
  return start < 0 ? words.slice(-1) : words.slice(start);
}

/** Without spaces, so "Spring Boot" is "SpringBoot". */
function compact(key: string): string {
  return withoutVendor(key.split(' ')).join('');
}

/** "PL/SQL" as "PL SQL", so its slash does not split it. */
export function joinSlashNames(name: string): string {
  return name.replace(SLASH_NAMES, '$1 $2');
}
