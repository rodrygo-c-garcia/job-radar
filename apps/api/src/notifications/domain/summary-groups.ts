import type { ClosingDay } from './la-paz-time.js';

/** The topics that a message can name, in the order of the summary. */
const ALERT_TOPIC_ORDER = ['development', 'qa', 'data'] as const;

export type AlertTopic = (typeof ALERT_TOPIC_ORDER)[number];

/** An opening is urgent when it closes within these days. */
const URGENT_DAYS = 3;

export interface GroupedOpening {
  topic: AlertTopic;
  closes: ClosingDay | null;
}

export interface SummaryGroup<T> {
  name: 'closing-soon' | AlertTopic;
  openings: T[];
}

/**
 * The openings of a summary, each one in one group. The urgent ones go first,
 * by closing day. The rest go by topic, in the order given. No group is empty.
 */
export function groupSummary<T extends GroupedOpening>(
  openings: readonly T[],
): SummaryGroup<T>[] {
  const daysLeft = ({ closes }: T) => closes?.daysLeft ?? Infinity;
  const isUrgent = (opening: T) => daysLeft(opening) <= URGENT_DAYS;
  const groups: SummaryGroup<T>[] = [
    {
      name: 'closing-soon',
      openings: openings
        .filter(isUrgent)
        .toSorted((one, other) => daysLeft(one) - daysLeft(other)),
    },
    ...ALERT_TOPIC_ORDER.map((topic) => ({
      name: topic,
      openings: openings.filter(
        (opening) => opening.topic === topic && !isUrgent(opening),
      ),
    })),
  ];
  return groups.filter((group) => group.openings.length > 0);
}
