export type ContactData =
  'an email' | 'a web address' | 'a user name' | 'a phone number';

const EMAIL = /[^\s@]@[\p{L}\p{M}\p{N}.-]+\.\p{L}{2,}/u;

const LINK =
  /[a-z][a-z\d+.-]*:\/\/|(?<![\p{L}\p{M}\p{N}])(?:(?:mailto|tel):\S|www\.)/iu;
/** Words joined by dots. The last one has letters, unlike in a version. */
const HOST =
  /(?:[\p{L}\p{M}\p{N}_-]+\.)+(\p{L}[\p{L}\p{M}\p{N}-]*[\p{L}\p{M}\p{N}])/gu;
/** Endings of files and libraries. None is the ending of a real address. */
const FILE_ENDINGS = new Set(
  (
    'js jsx mjs cjs ts tsx json yml yaml toml ini conf config properties lock ' +
    'html css scss sass less xml svg png jpg csv txt log pdf sql java kt cs ' +
    'php rb go exe jar war dll gradle dockerfile'
  ).split(' '),
);
/** Names with the ending of an address, and abbreviations. */
const NAMES_WITH_DOTS = new Set(
  (
    'asp.net ado.net vb.net ml.net socket.io draw.io readme.md main.py ' +
    'ee.uu p.ej'
  ).split(' '),
);

/** An @ that starts a word: a user, a decorator or a package. */
const AT_NAME = /(?<![\p{L}\p{M}\p{N}._%+-])@([\p{L}_][\p{L}\p{M}\p{N}_-]*)/gu;
const PACKAGE_SCOPES = new Set(
  (
    'angular angular-eslint apollo aws-sdk azure babel capacitor commitlint ' +
    'emotion eslint fastify fortawesome google-cloud grpc hookform ionic jest ' +
    'langchain mikro-orm mui nestjs ngrx nuxt nx opentelemetry playwright ' +
    'prisma radix-ui react-native react-navigation reduxjs rollup sentry ' +
    'storybook stripe supabase sveltejs swc tailwindcss tanstack ' +
    'testing-library trpc types typescript-eslint vitejs vitest vue'
  ).split(' '),
);
const DECORATORS = new Set(
  (
    'Autowired Bean Body Catch Column Component Configuration Controller ' +
    'ControllerAdvice Cron CrossOrigin Delete DeleteMapping Directive Entity ' +
    'EventListener ExceptionHandler Get GetMapping Global Headers HttpCode Id ' +
    'Inject Injectable Input KafkaListener ManyToMany ManyToOne Module ' +
    'NgModule Nullable OneToMany OneToOne Output Override Param Patch ' +
    'PatchMapping PathVariable Pipe Post PostMapping PreAuthorize PrimaryKey ' +
    'PrimaryGeneratedColumn Public Put PutMapping Query Qualifier Repository ' +
    'RequestBody RequestMapping RequestParam RestController ' +
    'RestControllerAdvice Roles Scheduled Service SpringBootTest Table Test ' +
    'Transactional UseGuards UseInterceptors UsePipes Valid Validated Value ' +
    'ViewChild import keyframes layer media supports'
  ).split(' '),
);

const PROFILE_PATH = /\/in\/[\p{L}\p{N}]/iu;
/** Networks that a developer names only to be found there. */
const PERSONAL_NETWORK =
  /(?<![\p{L}\p{N}])(?:linkedin|instagram|facebook|twitter|tiktok|skype)(?:\s*[:/]\s*[\p{L}\p{N}]|\s+[\p{L}\p{N}]+[-_\d])/iu;
/**
 * Networks that are also tools: "GitHub: ana" and "github/ana-perez", but not
 * "GitHub: despliegue automático" or "GitHub/GitLab".
 */
const TOOL_NETWORK =
  /(?<![\p{L}\p{N}])(?:github|gitlab|bitbucket|telegram|whatsapp|discord|youtube|medium|behance)(?:\s*:\s*[\p{L}\p{M}\p{N}_-]+\s*(?:$|[,;.)|\n])|\s*[:/]\s*[\p{L}\p{M}\p{N}]+[-_\d])/iu;

/** Digits in groups, with at most three separators between two of them. */
const DIGIT_GROUPS = /\+?\(?\d(?:[\s().·•∙⋅/−\p{Pd}]{0,3}\d){6,}/gu;
const YEAR = /^(?:19|20)\d\d$/;
/** Eight digits, as the phones of Bolivia. */
const LOCAL_PHONE = /^[23467]\d{7}$/;

/**
 * The first contact data in a text that is about to leave the computer, or null.
 * In doubt it is contact data: it is better to rewrite a sentence than to send
 * an address. What is allowed is in the lists above.
 */
export function findContactData(original: string): ContactData | null {
  const text = plainText(original);
  if (EMAIL.test(text)) return 'an email';
  if (LINK.test(text) || hasHost(text)) return 'a web address';
  if (hasUserName(text)) return 'a user name';
  if ([...text.matchAll(DIGIT_GROUPS)].some(([digits]) => isPhone(digits))) {
    return 'a phone number';
  }
  return null;
}

/** Words without case, accents or punctuation, with a space at both ends. */
export function wordsOf(text: string): string {
  const words = plainText(text)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu);
  return words ? ` ${words.join(' ')} ` : '';
}

/** Without invisible characters or other forms of the same letter or digit. */
function plainText(text: string): string {
  return text.replace(/\p{Cf}/gu, '').normalize('NFKC');
}

function hasHost(text: string): boolean {
  return [...text.matchAll(HOST)].some(
    ([host, ending = '']) =>
      !FILE_ENDINGS.has(ending.toLowerCase()) &&
      !NAMES_WITH_DOTS.has(host.toLowerCase()),
  );
}

function hasUserName(text: string): boolean {
  return (
    PROFILE_PATH.test(text) ||
    PERSONAL_NETWORK.test(text) ||
    TOOL_NETWORK.test(text) ||
    [...text.matchAll(AT_NAME)].some(
      ([, name = '']) => !PACKAGE_SCOPES.has(name) && !DECORATORS.has(name),
    )
  );
}

function isPhone(match: string): boolean {
  if (match.startsWith('+')) return true;
  const groups = match.match(/\d+/g) ?? [];
  const isDate =
    groups.some((group) => YEAR.test(group)) &&
    groups.every((group) => group.length <= 2 || YEAR.test(group));
  return !isDate && !isRoundNumber(groups);
}

/** As 1500000 or 2.500.000, but not 70 000 000, which can be a phone. */
function isRoundNumber(groups: readonly string[]): boolean {
  if (LOCAL_PHONE.test(groups.join(''))) return false;
  const [first = '', ...rest] = groups;
  if (rest.length === 0) return first.endsWith('000');
  return (
    first.length <= 3 &&
    rest.every((group) => group.length === 3) &&
    rest.at(-1) === '000'
  );
}
