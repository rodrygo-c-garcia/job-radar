import type { JobRequirement } from './job-reading.js';
import { isNamedIn, readNames, technologiesOf } from './skill-names.js';

const OR = /\s(?:o|ó|u|or)\s/i;

/**
 * Settles which requirements the job is about, because the AI does not always
 * say the same. A required technology that the title names is one, and what is
 * desirable or is not a technology never is. The rest is as the AI says. Of the
 * alternatives of a title, as "Java o .NET", a missing one does not count when
 * he has another. The statuses must be the corrected ones.
 */
export function markMain(
  requirements: readonly JobRequirement[],
  title: string,
): JobRequirement[] {
  const inTitle = requirements.filter(
    (requirement) => canBeMain(requirement) && isInTitle(requirement, title),
  );
  const isOneEnough =
    OR.test(title) && inTitle.some(({ status }) => status !== 'missing');

  return requirements.map((requirement) => {
    const isNamed =
      inTitle.includes(requirement) &&
      !(isOneEnough && requirement.status === 'missing');
    const isMain = canBeMain(requirement) && (requirement.isMain || isNamed);
    return { ...requirement, isMain };
  });
}

function canBeMain({ kind, importance }: JobRequirement): boolean {
  return kind === 'technology' && importance === 'required';
}

function isInTitle({ text }: JobRequirement, title: string): boolean {
  return isNamedIn(title, readNames(text.split(OR).flatMap(technologiesOf)));
}
