import { toPlain } from './plain-text';

/**
 * The logos that the panel has, with the names that people write for each one.
 * One without a logo of its own stays out: it never gets the one of another.
 */
const LOGO_WORDS = {
  angular: ['angular'],
  astro: ['astro'],
  bootstrap: ['bootstrap'],
  css: ['css', 'css3'],
  cypress: ['cypress'],
  django: ['django'],
  docker: ['docker', 'docker compose'],
  dotnet: ['.net', 'asp.net', 'dotnet'],
  elasticsearch: ['elasticsearch'],
  fastapi: ['fastapi'],
  figma: ['figma'],
  firebase: ['firebase'],
  flask: ['flask'],
  flutter: ['flutter'],
  gemini: ['gemini'],
  git: ['git'],
  github: ['github'],
  'github-actions': ['github actions'],
  gitlab: ['gitlab', 'gitlab ci'],
  'google-cloud': ['google cloud', 'gcp'],
  gradle: ['gradle'],
  graphql: ['graphql'],
  hibernate: ['hibernate'],
  html: ['html', 'html5'],
  ionic: ['ionic'],
  javascript: ['javascript'],
  jenkins: ['jenkins'],
  jest: ['jest'],
  jira: ['jira'],
  junit: ['junit', 'junit5'],
  kafka: ['kafka'],
  kotlin: ['kotlin'],
  kubernetes: ['kubernetes', 'k8s'],
  langchain: ['langchain'],
  laravel: ['laravel'],
  linux: ['linux'],
  mariadb: ['mariadb'],
  maven: ['maven'],
  mongodb: ['mongodb', 'mongo'],
  mysql: ['mysql'],
  nest: ['nestjs', 'nest.js'],
  next: ['nextjs', 'next.js'],
  nginx: ['nginx'],
  node: ['nodejs', 'node.js', 'node'],
  openapi: ['openapi'],
  php: ['php'],
  postgresql: ['postgresql', 'postgres'],
  postman: ['postman'],
  prisma: ['prisma'],
  python: ['python'],
  rabbitmq: ['rabbitmq'],
  react: ['react', 'react.js', 'reactjs', 'react native'],
  redis: ['redis'],
  redux: ['redux'],
  sap: ['sap'],
  sass: ['sass', 'scss'],
  sequelize: ['sequelize'],
  'spring-boot': ['spring boot', 'springboot'],
  'spring-security': ['spring security'],
  sqlite: ['sqlite'],
  supabase: ['supabase'],
  svelte: ['svelte'],
  swagger: ['swagger'],
  tailwind: ['tailwind', 'tailwindcss', 'tailwind css'],
  terraform: ['terraform'],
  typeorm: ['typeorm'],
  typescript: ['typescript'],
  vercel: ['vercel'],
  vite: ['vite'],
  vitest: ['vitest'],
  vue: ['vue', 'vue.js', 'vuejs'],
  // Also common words, so they must be the whole name.
  express: [],
  go: [],
  rust: [],
  spring: [],
} satisfies Record<string, string[]>;

const WHOLE_NAMES = new Map<string, LogoName>([
  ['express', 'express'],
  ['express.js', 'express'],
  ['expressjs', 'express'],
  ['go', 'go'],
  ['golang', 'go'],
  ['rust', 'rust'],
  ['spring', 'spring'],
  ['spring framework', 'spring'],
]);

/** What the ones without a logo are. The first kind that matches wins. */
const KIND_WORDS = {
  ai: ['ia', 'ai', 'llm', 'llms', 'rag', 'cag', 'prompt', 'prompts', 'openai'],
  practice: [
    'arquitectura',
    'clean',
    'ddd',
    'patrones',
    'scrum',
    'solid',
    'tdd',
    'agiles',
    'agile',
    'kanban',
    'hexagonal',
    'microservices',
    'microservicios',
    'multitenancy',
    'multitenant',
    'principios',
  ],
  pipeline: ['ci', 'cd', 'devops', 'despliegue'],
  cloud: ['aws', 'azure', 'cloud', 'nube', 's3', 'ec2', 'lambda'],
  test: [
    'pruebas',
    'test',
    'tests',
    'testing',
    'testcontainers',
    'playwright',
    'selenium',
    'mockito',
    'restassured',
    'rest assured',
    'qa',
  ],
  queue: ['bullmq', 'cola', 'colas', 'sqs', 'jms'],
  server: ['jboss', 'wildfly', 'weblogic', 'glassfish', 'tomcat'],
  interface: ['jsf', 'primefaces', 'swing', 'javafx'],
  data: ['power bi', 'etl', 'tableau', 'excel', 'datos'],
  api: ['api', 'apis', 'rest', 'soap', 'websocket', 'websockets', 'grpc'],
  database: ['sql', 'jpa', 'jdbc', 'oracle', 'orm', 'nosql', 'dynamodb'],
  java: ['java'],
  language: ['c#', 'c++', 'c', 'visual basic', 'cobol', 'abap'],
} satisfies Record<string, string[]>;

/** The words above that a sentence also has when it names no technology. */
const PLAIN_WORDS = new Set(
  (
    'ia ai llm llms prompt prompts ci cd devops despliegue cloud nube lambda ' +
    'pruebas test tests testing qa cola colas swing etl excel datos api apis ' +
    'rest orm nosql c'
  ).split(' '),
);

export type LogoName = keyof typeof LOGO_WORDS;
export type TechnologyKind = keyof typeof KIND_WORDS | 'tool';

export interface TechnologySign {
  /** Null when there is no logo that is really its own. */
  logo: LogoName | null;
  /** For the icon of the ones without a logo. */
  kind: TechnologyKind;
}

const LOGOS = toPhrases<LogoName>(LOGO_WORDS);
const KINDS = Object.entries(KIND_WORDS) as [TechnologyKind, string[]][];

/**
 * How people write each technology that the panel knows, in lower case. The
 * ways of working and the common words are not here.
 */
export const TECHNOLOGY_NAMES: readonly string[] = [
  ...Object.values(LOGO_WORDS).flat(),
  ...KINDS.filter(([kind]) => kind !== 'practice')
    .flatMap(([, words]) => words)
    .filter((word) => !PLAIN_WORDS.has(word)),
];

/** Names that are common words too, unless they are written exactly so. */
export const EXACT_NAMES: readonly string[] = [
  'Express',
  'Go',
  'REST',
  'Rust',
  'Spring',
];

/** How to draw something that a profile names, as people write it. */
export function signOf(name: string): TechnologySign {
  const text = ` ${toWords(name)} `;
  const logo =
    LOGOS.find(([phrase]) => text.includes(` ${phrase} `))?.[1] ??
    wholeName(name);
  return { logo, kind: logo ? 'tool' : kindOf(text) };
}

/**
 * The names whose signs tell a stack at a glance, each sign once: its logos, or
 * the icons of the kinds when it has no logo at all.
 */
export function distinctSigns(names: readonly string[]): string[] {
  const withLogo = names.filter((name) => signOf(name).logo !== null);
  const drawn = withLogo.length > 0 ? withLogo : names;
  const bySign = new Map<string, string>();
  for (const name of drawn) {
    const { logo, kind } = signOf(name);
    const sign = logo ?? kind;
    if (!bySign.has(sign)) bySign.set(sign, name);
  }
  return [...bySign.values()];
}

function kindOf(text: string): TechnologyKind {
  // "Azure DevOps" is a cloud before a way to deploy.
  if (text.startsWith(' azure ')) return 'cloud';
  const found = KINDS.find(([, words]) =>
    words.some((word) => text.includes(` ${word} `)),
  );
  return found?.[0] ?? 'tool';
}

/** Also as one of the names of a list, such as "Go/Rust". */
function wholeName(name: string): LogoName | null {
  for (const part of name.split(/[/,]/)) {
    const logo = WHOLE_NAMES.get(toWords(part));
    if (logo) return logo;
  }
  return null;
}

/** The longest first, so "Spring Boot" is not taken as something shorter. */
function toPhrases<T extends string>(words: Record<T, string[]>) {
  return (Object.entries(words) as [T, string[]][])
    .flatMap(([logo, phrases]) =>
      phrases.map((phrase): [string, T] => [phrase, logo]),
    )
    .toSorted(([one], [other]) => other.length - one.length);
}

/** Words in lower case with one space, and the signs of "C#" and ".NET". */
export function toWords(name: string): string {
  return toPlain(name)
    .replace(/[^\p{L}\p{N}#+.]+/gu, ' ')
    .replace(/\.(?= |$)/g, '')
    .trim();
}
