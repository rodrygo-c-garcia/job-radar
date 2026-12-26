export type ContactData = 'an email' | 'a phone number' | 'a web address';

const EMAIL = /[^\s@]@[\p{L}\p{M}\p{N}.-]+\.\p{L}{2,}/u;

/** Digits in groups, with at most three separators between two of them. */
const DIGIT_GROUPS = /\+?\(?\d(?:[ \u00a0().–-]{0,3}\d){6,}/g;
const YEAR = /^(?:19|20)\d\d$/;
/** Eight digits, as the phones of Bolivia. */
const LOCAL_PHONE = /^[23467]\d{7}$/;

const LINK = /[a-z][a-z\d+.-]*:\/\/|(?:mailto|tel):|\bwww\./i;
const HOST = /(?:[\p{L}\p{M}\p{N}_-]+\.)+(\p{L}{2,})(\/[^\s/])?/gu;
/** Endings of an address that no technology uses in its name. */
const ADDRESS_ENDINGS = new Set(
  (
    'com org edu gob gov info biz dev app me link page site online tech xyz ' +
    'cloud pro blog store co cc tv gg ee ly gl bo ar br cl ec es eu mx pe uk us uy'
  ).split(' '),
);
/** Endings that are also in names, as ASP.NET, Socket.IO or install.sh. */
const DOUBTFUL_ENDINGS = new Set('net io ai sh in to la'.split(' '));
const TECHNOLOGIES = new Set(['asp.net', 'ado.net', 'vb.net', 'socket.io']);

/**
 * The first contact data in a text that is about to leave the computer, or null.
 * In doubt it is contact data, except for dates, big round numbers and names
 * such as Node.js or ASP.NET. `ownHosts` are addresses of the candidate, found
 * whatever their ending.
 */
export function findContactData(
  text: string,
  ownHosts: readonly string[] = [],
): ContactData | null {
  if (EMAIL.test(text)) return 'an email';
  if (hasWebAddress(text, ownHosts)) return 'a web address';
  if ([...text.matchAll(DIGIT_GROUPS)].some(([digits]) => isPhone(digits))) {
    return 'a phone number';
  }
  return null;
}

function hasWebAddress(text: string, ownHosts: readonly string[]): boolean {
  const lowerCase = text.toLowerCase();
  return (
    LINK.test(text) ||
    ownHosts.some((host) => lowerCase.includes(host)) ||
    [...text.matchAll(HOST)].some(([match, ending = '', path]) => {
      // A sentence without its space, as "Terminó.Me gustó".
      if (/^\p{Lu}\p{Ll}/u.test(ending)) return false;
      const host = match.slice(0, match.length - (path?.length ?? 0));
      const name = host.toLowerCase();
      if (ADDRESS_ENDINGS.has(ending.toLowerCase())) return true;
      return (
        DOUBTFUL_ENDINGS.has(ending.toLowerCase()) &&
        !TECHNOLOGIES.has(name) &&
        (path !== undefined || name.split('.').length > 2)
      );
    })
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

/** As 1500000 or 2.500.000. */
function isRoundNumber(groups: readonly string[]): boolean {
  const [first = '', ...rest] = groups;
  if (rest.length === 0)
    return first.endsWith('000') && !LOCAL_PHONE.test(first);
  return (
    first.length <= 3 &&
    rest.every((group) => group.length === 3) &&
    rest.at(-1) === '000'
  );
}
