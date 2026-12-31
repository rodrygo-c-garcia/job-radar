import {
  hasAny,
  hasAnyStuck,
  normalizeText,
  removePhrases,
  splitSentences,
} from './normalize-text.js';

/** `data` includes AI. `other` is not a software job. */
export const OPENING_TOPICS = ['development', 'qa', 'data', 'other'] as const;

export type OpeningTopic = (typeof OPENING_TOPICS)[number];

export interface OpeningText {
  title: string;
  description: string;
  /** What the category of its site is about, when the site has it as data. */
  category?: 'development' | 'data';
}

// Every word is in lower case and without accents, and matches as a whole.

/** They always mean the quality of software. */
const QA_PHRASES = [
  'tester',
  'testers',
  'testing',
  'test engineer',
  'test automation',
  'sdet',
  'qa automation',
  'analista de pruebas',
  'pruebas de software',
  'calidad de software',
  'automatizacion de pruebas',
];

/** Alone they can be the quality control of a factory. */
const AMBIGUOUS_QA_PHRASES = ['qa', 'quality assurance'];

/** People who build. A manager or assistant of the same area does not count. */
const TECHNICAL_ROLES = [
  'analista',
  'analyst',
  'arquitecto',
  'arquitecta',
  'architect',
  'cientifico',
  'cientifica',
  'scientist',
  'consultor',
  'consultora',
  'especialista',
  'specialist',
  'ingeniero',
  'ingeniera',
  'ing',
  'engineer',
  'pasante',
  'practicante',
  'intern',
];

const DEVELOPER_ROLES = [
  'desarrollador',
  'desarrolladora',
  'desarrolladores',
  'desarrolladoras',
  'developer',
  'developers',
  'programador',
  'programadora',
  'programadores',
  'programadoras',
  'programmer',
];

/** They make a data job together with a technical or developer role. */
const DATA_WORDS = [
  'datos',
  'data',
  'analitica',
  'analytics',
  'bi',
  'business intelligence',
  'inteligencia de negocios',
  'etl',
  'ia',
  'ai',
  'inteligencia artificial',
  'artificial intelligence',
  'machine learning',
  'aprendizaje automatico',
  'mlops',
  'llm',
];

/** "BASE DE DATOS" is also the label of a pool of candidates. */
const NOT_DATA_PHRASES = [
  'base de datos',
  'bases de datos',
  'centro de datos',
  'data center',
  'entrada de datos',
  'data entry',
  'proteccion de datos',
];

/** Here the role goes right before the database: it is not the pool label. */
const DATABASE_ROLE =
  /\b(administrador|administradora|analista|especialista|ingeniero|ingeniera)( a)? (de|en) bases? de datos\b/;
const DATABASE_PHRASES = ['dba', 'database administrator', 'database engineer'];

/** They name a development job by themselves. */
const DEVELOPMENT_PHRASES = [
  'backend',
  'back end',
  'frontend',
  'front end',
  'fullstack',
  'full stack',
  'devops',
  'devsecops',
  'site reliability',
  'tech lead',
  'desarrollo de software',
  'desarrollo de sistemas',
  'desarrollo de aplicaciones',
  'desarrollo web',
  'desarrollo movil',
  'ingenieria de software',
  'software development',
  'web development',
];

/** They make a development job together with a technical role. */
const SOFTWARE_WORDS = [
  'software',
  'java',
  'javascript',
  'typescript',
  'python',
  'php',
  'net',
  'angular',
  'react',
  'node',
  'android',
  'ios',
  'flutter',
  'mobile',
];

/** Sales or support of software, not building it. */
const NOT_BUILDING_PHRASES = [
  'proyectos de software',
  'soporte de software',
  'venta de software',
  'ventas de software',
  'licencias de software',
];

/** Developers and programmers of something else, such as sales or production. */
const OTHER_TRADES = [
  'negocio',
  'negocios',
  'business developer',
  'venta',
  'ventas',
  'sales',
  'comercial',
  'mercado',
  'mercados',
  'cartera',
  'clientes',
  'proveedores',
  'inmobiliario',
  'produccion',
  'mantenimiento',
  'cnc',
];

/** They name software, but "sistemas" can also be the ones of a factory. */
const PRODUCT_WORDS = [
  ...SOFTWARE_WORDS,
  'web',
  'movil',
  'app',
  'apps',
  'aplicaciones',
];

/** They keep a developer in software, as in "WEB PARA VENTAS". */
const DEVELOPER_WORDS = [...PRODUCT_WORDS, 'sistemas'];

/** With a technical role they can be another job, such as support or networks. */
const AMBIGUOUS_WORDS = [
  'desarrollo',
  'sistemas',
  'systems',
  'informatica',
  'informatico',
  'ti',
  'it',
  'tecnologia',
  'programacion',
];

/** They show in a description that the job builds software. */
const BUILDING_PHRASES = [
  'desarrollo web',
  'desarrollo backend',
  'desarrollo frontend',
  'desarrollo full stack',
  'programacion de aplicaciones',
  'programar en',
  'lenguajes de programacion',
  // Only developers name these tools.
  'spring boot',
  'laravel',
  'django',
  'angular',
  'react',
  'vue',
  'node js',
  'nodejs',
];

/**
 * They show in a description that the quality is the one of software. A factory
 * also develops systems, of quality or management, so that is not enough.
 */
const SOFTWARE_QUALITY_PHRASES = [
  ...BUILDING_PHRASES,
  'desarrollo de software',
  'software development',
  'calidad de software',
  'calidad del software',
  'software quality',
  'pruebas de software',
  'software testing',
  'testing de software',
  'automatizacion de pruebas',
  'pruebas automatizadas',
  'test automation',
  'automated tests',
  'automated testing',
  'casos de prueba',
  'test cases',
  'pruebas de regresion',
  'regression testing',
  'pruebas de aplicaciones',
  'productos de software',
  'pruebas funcionales',
  'planes de prueba',
  'testing',
  'bug',
  'bugs',
  'scrum',
  'api',
  'apis',
  'aplicacion web',
  'aplicacion movil',
  'aplicaciones web',
  'aplicaciones moviles',
  'web applications',
  'mobile applications',
  // Only software teams name these tools.
  'selenium',
  'cypress',
  'playwright',
  'appium',
  'jmeter',
  'postman',
  'jira',
];

/** "Desarrollo y mantenimiento de sistemas": a verb, links and a thing. */
const BUILDING_VERBS = new Set(
  'desarrollar desarrollo desarrollaras develop developing development'.split(
    ' ',
  ),
);
const BUILDING_LINKS = new Set(
  (
    'de del y e o el la los las nuevo nuevos nueva nuevas diseno disenar ' +
    'implementacion implementar mantenimiento mantener and of new'
  ).split(' '),
);
const BUILT_THINGS = new Set(
  (
    'software aplicacion aplicaciones sistema sistemas api apis ' +
    'microservicios funcionalidades applications systems'
  ).split(' '),
);

/** Working with developers is not developing. */
const OTHER_TEAMS = [
  'area de desarrollo',
  'equipo de desarrollo',
  'equipos de desarrollo',
  'proveedor de desarrollo',
  'proveedores de desarrollo',
];

/** Somebody that sells software, when the title has no role that builds it. */
const SALES_PHRASES = [
  'venta',
  'ventas',
  'preventa',
  'sales',
  'presales',
  'comercial',
  'account executive',
  'account manager',
];

/**
 * In a category of technology, they name a job that builds no software. The
 * quality is here because the words already looked for the one of software.
 */
const NOT_BUILDING_TITLES = [
  ...SALES_PHRASES,
  // Support.
  'soporte',
  'support',
  'help desk',
  'helpdesk',
  'service desk',
  'mesa de ayuda',
  // Recruiting.
  'recruiter',
  'recruiting',
  'recruitment',
  'reclutador',
  'reclutadora',
  'reclutamiento',
  'talent acquisition',
  // Networks.
  'network',
  'networks',
  'redes',
  // Quality.
  ...AMBIGUOUS_QA_PHRASES,
  'calidad',
  'quality',
];

const AMBIGUOUS_TITLES = ['lider tecnico'];

/** Enough to be a software job, or to need the description to know it. */
const POSSIBLE_TITLES = [
  // "QA/QC" without its punctuation.
  'qaqc',
  ...QA_PHRASES,
  ...AMBIGUOUS_QA_PHRASES,
  ...DATABASE_PHRASES,
  ...DEVELOPMENT_PHRASES,
  ...DEVELOPER_ROLES,
  ...AMBIGUOUS_TITLES,
];
/** The same, only next to a technical role. */
const POSSIBLE_WORDS = [
  ...DATA_WORDS,
  ...SOFTWARE_WORDS,
  ...AMBIGUOUS_WORDS,
  // "ASP.NET" without its punctuation: "net" is too short to find it.
  'aspnet',
];

/**
 * The words say the topic. When they find no software, the category of the site
 * does, unless the title clearly names another job.
 */
export function classifyTopic(opening: OpeningText): OpeningTopic {
  const topic = topicByWords(opening);
  const { category } = opening;
  if (topic !== 'other' || category === undefined) return topic;
  return hasAny(normalizeText(opening.title), NOT_BUILDING_TITLES)
    ? 'other'
    : category;
}

/** The title decides. The description counts only when the title is ambiguous. */
function topicByWords(opening: OpeningText): OpeningTopic {
  const title = normalizeText(opening.title);
  if (hasAny(title, QA_PHRASES)) return 'qa';
  if (hasAny(title, AMBIGUOUS_QA_PHRASES)) {
    return isSoftwareQuality(title, opening.description) ? 'qa' : 'other';
  }
  if (isSalesTitle(title)) return 'other';
  if (isDataTitle(title)) return 'data';
  if (isDevelopmentTitle(title)) return 'development';
  if (isAmbiguousTitle(title) && buildsSoftware(opening.description)) {
    return 'development';
  }
  return 'other';
}

/**
 * Whether `classifyTopic` could find a software job in a title known only by its
 * words, mixed with others such as the company. It ignores what rules a title
 * out, because those words may not be of the title.
 */
export function mayBeSoftware(words: string): boolean {
  const text = normalizeText(words);
  return (
    hasAnyStuck(text, POSSIBLE_TITLES) ||
    DATABASE_ROLE.test(text) ||
    (hasAnyStuck(text, TECHNICAL_ROLES) && hasAnyStuck(text, POSSIBLE_WORDS))
  );
}

function isSoftwareQuality(title: string, description: string): boolean {
  return (
    hasAny(title, PRODUCT_WORDS) ||
    isDataTitle(title) ||
    isDevelopmentTitle(title) ||
    hasAny(normalizeText(description), SOFTWARE_QUALITY_PHRASES) ||
    (isAmbiguousTitle(title) && buildsSoftware(description))
  );
}

function isSalesTitle(title: string): boolean {
  return (
    hasAny(title, SALES_PHRASES) &&
    !hasAny(title, [...TECHNICAL_ROLES, ...DEVELOPER_ROLES])
  );
}

function isDataTitle(title: string): boolean {
  if (hasAny(title, DATABASE_PHRASES) || DATABASE_ROLE.test(title)) return true;
  return (
    hasAny(title, [...TECHNICAL_ROLES, ...DEVELOPER_ROLES]) &&
    hasAny(removePhrases(title, NOT_DATA_PHRASES), DATA_WORDS)
  );
}

function isDevelopmentTitle(title: string): boolean {
  if (hasAny(title, DEVELOPMENT_PHRASES)) return true;
  if (hasAny(title, DEVELOPER_ROLES)) {
    return hasAny(title, DEVELOPER_WORDS) || !hasAny(title, OTHER_TRADES);
  }
  return (
    hasAny(title, TECHNICAL_ROLES) &&
    hasAny(removePhrases(title, NOT_BUILDING_PHRASES), SOFTWARE_WORDS)
  );
}

function isAmbiguousTitle(title: string): boolean {
  return (
    hasAny(title, AMBIGUOUS_TITLES) ||
    (hasAny(title, TECHNICAL_ROLES) && hasAny(title, AMBIGUOUS_WORDS))
  );
}

function buildsSoftware(description: string): boolean {
  return splitSentences(description).some((words) => {
    const sentence = removePhrases(words.join(' '), OTHER_TEAMS);
    return hasAny(sentence, BUILDING_PHRASES) || namesBuiltThing(sentence);
  });
}

function namesBuiltThing(sentence: string): boolean {
  const words = sentence.split(' ');
  return words.some((word, index) => {
    if (!BUILDING_VERBS.has(word)) return false;
    const thing = words
      .slice(index + 1)
      .find((candidate) => !BUILDING_LINKS.has(candidate));
    return thing !== undefined && BUILT_THINGS.has(thing);
  });
}
