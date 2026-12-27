import type { AlertLevel } from './job-match.js';
import type { ClosingDay } from './la-paz-time.js';

/** The topics that a message can name, in the order of the summary. */
const ALERT_TOPIC_ORDER = ['development', 'qa', 'data'] as const;

export type AlertTopic = (typeof ALERT_TOPIC_ORDER)[number];

/** An opening is urgent when it closes within these days. */
const URGENT_DAYS = 3;

export interface GroupedOpening {
  topic: AlertTopic;
  closes: ClosingDay | null;
  /** Null without a score. */
  match: { score: number; level: AlertLevel } | null;
}

export interface SummaryGroup<T> {
  name: 'closing-soon' | AlertLevel | 'without-score' | AlertTopic;
  openings: T[];
}

/**
 * The openings of a summary, each one in one group. The urgent ones go first,
 * by closing day, and then the ones of each level by score. The ones without a
 * score go last, or by topic when no opening has one, as when the analysis is
 * off. Otherwise the order is the given one. No group is empty.
 */
export function groupSummary<T extends GroupedOpening>(
  openings: readonly T[],
): SummaryGroup<T>[] {
  const daysLeft = ({ closes }: T) => closes?.daysLeft ?? Infinity;
  const isUrgent = (opening: T) => daysLeft(opening) <= URGENT_DAYS;
  const score = ({ match }: T) => match?.score ?? 0;
  const rest = openings.filter((opening) => !isUrgent(opening));
  const ofLevel = (level: AlertLevel): SummaryGroup<T> => ({
    name: level,
    openings: rest
      .filter(({ match }) => match?.level === level)
      .toSorted((one, other) => score(other) - score(one)),
  });
  const unscored = rest.filter(({ match }) => !match);

  const groups: SummaryGroup<T>[] = [
    {
      name: 'closing-soon',
      openings: openings
        .filter(isUrgent)
        .toSorted((one, other) => daysLeft(one) - daysLeft(other)),
    },
    ofLevel('apply'),
    ofLevel('try'),
    ...(openings.some(({ match }) => match)
      ? [{ name: 'without-score' as const, openings: unscored }]
      : ALERT_TOPIC_ORDER.map((topic) => ({
          name: topic,
          openings: unscored.filter((opening) => opening.topic === topic),
        }))),
  ];
  return groups.filter((group) => group.openings.length > 0);
}
