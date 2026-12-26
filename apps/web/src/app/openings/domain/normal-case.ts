// The same rules as the alerts of the API (normal-case.ts of notifications), so
// that a title reads the same in Telegram and here.

/** They stay in lower case, except at the start. */
const JOINING_WORDS = new Set(
  'a al con de del e el en la las lo los o para por sin u un una y'.split(' '),
);

/** They stay in capitals. A word with a number, such as D365, does too. */
const ACRONYMS = new Set(
  (
    'ABAP AI API APIS AWS BD BI CRM CSS DBA ERP ETL GCP HTML IA IOT IT JS ' +
    'ML NET PHP PL QA QC RPA SAP SQL TI TIC TICS UI UX II III ' +
    // How a bank starts its titles: national office and Santa Cruz.
    'ON SC'
  ).split(' '),
);

/** Names with capitals of their own. */
const NAMES = new Map(
  'DevOps DevSecOps GitHub GraphQL iOS JavaScript MySQL NestJS PostgreSQL TypeScript'
    .split(' ')
    .map((name) => [name.toUpperCase(), name]),
);

/** From here a title needs a smaller size to not fill the screen. */
const LONG_TITLE = 60;

const WORD = /[\p{L}\p{M}\p{N}]+/gu;
/** What comes before a word that starts a part of the text, or initials. */
const START = /^$|\.$|[,;:/|(–—-]\s*$/;
/** What comes before the letter of a gender, as in "(A)" and "/A". */
const ENDING = /[(/]$/;

/**
 * A title or place published all in capitals, easier to read: "SANTA CRUZ DE
 * LA SIERRA" is "Santa Cruz de la Sierra". Any other text stays as it is.
 */
export function toNormalCase(text: string): string {
  if (text !== text.toUpperCase()) return text;
  return text.replace(WORD, (word, offset: number) => {
    if (ACRONYMS.has(word) || /\p{N}/u.test(word)) return word;
    const name = NAMES.get(word);
    if (name) return name;
    const lower = word.toLowerCase();
    if (JOINING_WORDS.has(lower)) {
      const before = text.slice(0, offset);
      const isEnding = word.length === 1 && ENDING.test(before);
      if (isEnding || !START.test(before)) return lower;
    }
    const [first = '', ...rest] = word;
    return first + rest.join('').toLowerCase();
  });
}

export function isLongTitle(title: string): boolean {
  return title.length > LONG_TITLE;
}
