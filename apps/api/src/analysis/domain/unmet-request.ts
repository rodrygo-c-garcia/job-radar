import { isNamedIn, joinSlashNames, type SkillNames } from './skill-names.js';

/** "8 o superior" is one thing, not two. */
const OR_MORE =
  /\s[oóu]\s+(?:superior(?:es)?|más|mas|mayor|posterior(?:es)?|higher|later|above|newer)(?![\p{L}])/giu;
const ONE_IS_ENOUGH =
  /(?<!\p{L})(?:al menos un[oa]|(?:algun|cualquier|un)[oa] de|at least one|one of|etc)(?!\p{L})/giu;
const OR = /\s(?:y\/o|and\/or|o|ó|u|or)\s/i;
const LIST = /[,;/]/;
const AND = /\s(?:y|e|and)\s|\s\+\s/i;
const AND_WITH = /\s(?:y|e|and|con|with)\s|\s\+\s/i;

/**
 * What a requirement asks for that he does not have:
 * - `nothing`: he can meet it, although it names something that he lacks.
 * - `part`: it asks for something that he lacks and for something else.
 * - `all`: it asks only for what he lacks.
 *
 * It asks for all its parts, except when an "o", an "etc." or an "al menos uno"
 * says that one is enough. A general thing with names in brackets, as "Bases de
 * datos (MySQL, Oracle)", asks for the general thing.
 */
export function unmetRequest(
  text: string,
  lacking: SkillNames,
  confirmed: SkillNames,
): 'nothing' | 'part' | 'all' {
  const lacks = (part: string): boolean => isNamedIn(part, lacking, confirmed);
  const isOther = (part: string): boolean =>
    /[\p{L}\p{N}]/u.test(part) && !lacks(part);

  const plain = joinSlashNames(text).replace(OR_MORE, ' ');
  const request = plain
    .replace(ONE_IS_ENOUGH, ' ')
    .replace(/\((?=[oóu]\s)/gi, ' ')
    .replace(/([^(),;]*)\(([^()]*)\)/g, (_, general: string, names: string) =>
      isOther(general) ? general : `${general} ${names}`,
    );
  const isList = plain.search(ONE_IS_ENOUGH) >= 0;

  const isUnmet = (part: string): boolean => {
    if (!lacks(part)) return false;
    if (!isList && !OR.test(part)) return true;
    return !part
      .split(OR)
      .flatMap((option) => option.split(LIST))
      .some(isOther);
  };
  if (!request.split(AND_WITH).some(isUnmet)) return 'nothing';

  const asksForMore =
    isNamedIn(request, confirmed, lacking) ||
    request
      .split(AND)
      .flatMap((part) => part.split(LIST))
      .some(isOther);
  return asksForMore ? 'part' : 'all';
}
