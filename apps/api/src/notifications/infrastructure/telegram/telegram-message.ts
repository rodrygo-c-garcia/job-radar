import type { Alert } from '../../domain/alert.js';
import type { AlertedMatch, AlertLevel } from '../../domain/job-match.js';
import type { ClosingDay } from '../../domain/la-paz-time.js';
import type { AlertedOpening } from '../../domain/opening-alerts.js';
import type {
  DownSource,
  RecoveredSource,
} from '../../domain/source-alerts.js';
import {
  type AlertTopic,
  groupSummary,
  type SummaryGroup,
} from '../../domain/summary-groups.js';

/**
 * Telegram counts the characters without the markup. This counts them all, so
 * a message always fits and its links stay far below any other limit.
 */
const MAX_LENGTH = 4096;
/** Room for the line that says how many do not fit in a list. */
const REST_LENGTH = 60;

/** Longest escaped texts of a message with one opening, and of an item. */
const ALONE = { title: 500, other: 300 };
const IN_LIST = { title: 200, other: 80 };
/** Of the AI. A requirement can be a list of ten careers. */
const OF_MATCH = { requirement: 60, warning: 100, reason: 300 };

const TOPICS: Record<AlertTopic, { emoji: string; name: string }> = {
  development: { emoji: '💻', name: 'Desarrollo' },
  qa: { emoji: '🧪', name: 'QA' },
  data: { emoji: '📊', name: 'Datos e IA' },
};
const LEVELS: Record<AlertLevel, { emoji: string; name: string }> = {
  apply: { emoji: '🟢', name: 'Aplicá ya' },
  try: { emoji: '🟡', name: 'Podés intentar' },
};
const WITHOUT_SCORE = { emoji: '🤖', name: 'Sin puntaje todavía' };

const GROUPS: Record<
  SummaryGroup<unknown>['name'],
  { emoji: string; name: string }
> = {
  'closing-soon': { emoji: '⏰', name: 'Cierran pronto' },
  ...LEVELS,
  'without-score': WITHOUT_SCORE,
  ...TOPICS,
};

/** The text of an alert, in the HTML that Telegram understands. */
export function toTelegramMessage(alert: Alert): string {
  switch (alert.kind) {
    case 'opening':
      return openingMessage(alert.openings[0]);
    case 'summary':
      return summaryMessage(alert.openings);
    case 'source-down':
      return downMessage(alert.sources);
    case 'source-recovered':
      return recoveredMessage(alert.sources);
  }
}

function openingMessage(opening: AlertedOpening): string {
  const company = toHtml(opening.company, ALONE.other);
  const city = toHtml(opening.city, ALONE.other);
  const title = toHtml(opening.title, ALONE.title);
  const { match } = opening;
  const topic = TOPICS[opening.topic];
  const closes = opening.closes && ` · ⏳ Cierra ${closingDay(opening.closes)}`;
  // One for each source that publishes the job.
  const links = [opening, ...opening.twins].map(
    ({ url }) => `🔗 ${link(url, `Ver en ${siteOf(url)}`)}`,
  );
  return [
    match ? `${scoreLine(match)}\n<b>${title}</b>` : `🆕 <b>${title}</b>`,
    company && `🏢 ${company}`,
    city && `📍 ${city}`,
    !match && `${topic.emoji} ${topic.name}`,
    `📅 Publicada el ${opening.postedOn}${closes ?? ''}`,
    match ? matchLines(match) : `${WITHOUT_SCORE.emoji} ${WITHOUT_SCORE.name}`,
    `\n${links.join('\n')}`,
  ]
    .filter(Boolean)
    .join('\n');
}

function scoreLine({ score, level }: AlertedMatch): string {
  const { emoji, name } = LEVELS[level];
  return `${emoji} <b>${score} · ${name}</b>`;
}

/** How the job fits him, after an empty line. Empty without anything to say. */
function matchLines(match: AlertedMatch): string {
  const { requirement, warning, reason } = OF_MATCH;
  const met = match.met.map((text) => toHtml(text, requirement)).join(', ');
  const missing = match.missing
    .map(
      ({ text, isDesirable }) =>
        toHtml(text, requirement) + (isDesirable ? ' (deseable)' : ''),
    )
    .join(', ');
  const brakes = match.brakes.map((text) => toHtml(text, warning)).join(' · ');
  const warnings = match.warnings
    .map((text) => toHtml(text, warning))
    .join(' · ');
  const why = toHtml(match.reason, reason);
  const lines = [
    met && `✅ Cumplís: ${met}`,
    missing && `⚠️ Te falta: ${missing}`,
    brakes && `✋ ${brakes}`,
    warnings && `👀 Tené en cuenta: ${warnings}`,
    why && `💬 ${why}`,
  ].filter(Boolean);
  return lines.length > 0 ? `\n${lines.join('\n')}` : '';
}

function closingDay({ on, daysLeft }: ClosingDay): string {
  return nearDay(daysLeft) ?? `el ${on} (faltan ${daysLeft} días)`;
}

/** Null when the day is not so near that it has a name. */
function nearDay(daysLeft: number): string | null {
  if (daysLeft === 0) return 'HOY';
  return daysLeft === 1 ? 'mañana' : null;
}

function summaryMessage(openings: readonly AlertedOpening[]): string {
  const count = openings.length;
  return listMessage(
    '📋',
    count === 1
      ? '1 vacante abierta para vos'
      : `${count} vacantes abiertas para vos`,
    // The urgent ones go first, so they are never the ones that do not fit.
    groupSummary(openings).map((group) => {
      const { emoji, name } = GROUPS[group.name];
      return {
        title: `${emoji} <b>${name.toUpperCase()}</b>`,
        items: group.openings.map(summaryItem),
      };
    }),
  );
}

/** The score and the title, and a second line with the rest. */
function summaryItem(opening: AlertedOpening): string {
  const { closes, match, twins } = opening;
  const others = twins.map(({ url }) => link(url, siteOf(url))).join(' y ');
  const details = [
    toHtml(opening.company, IN_LIST.other),
    toHtml(opening.city, IN_LIST.other),
    closes && `cierra ${nearDay(closes.daysLeft) ?? closes.on}`,
    others && `también en ${others}`,
  ]
    .filter(Boolean)
    .join(' · ');
  const score = match ? `${match.score} · ` : '';
  const title = score + link(opening.url, toHtml(opening.title, IN_LIST.title));
  return details ? `${title}\n   ${details}` : title;
}

function downMessage(sources: readonly DownSource[]): string {
  const count = sources.length;
  return listMessage(
    '⚠️',
    count === 1
      ? 'Una fuente de vacantes tiene problemas'
      : `${count} fuentes de vacantes tienen problemas`,
    [
      {
        items: sources.map(({ name, since, problem }) => {
          const what =
            problem === 'empty'
              ? 'de pronto no muestra ninguna vacante'
              : 'falla al revisarla';
          return `${toHtml(name, IN_LIST.other)}: ${what} (desde el ${since})`;
        }),
      },
    ],
    'Mientras tanto pueden faltarte sus vacantes nuevas. Habrá otro aviso cuando se solucione.',
  );
}

function recoveredMessage(sources: readonly RecoveredSource[]): string {
  const count = sources.length;
  return listMessage(
    '✅',
    count === 1
      ? 'Una fuente de vacantes ya no tiene problemas'
      : `${count} fuentes de vacantes ya no tienen problemas`,
    [
      {
        items: sources.map(({ name, hasOpenings }) => {
          const what = hasOpenings
            ? 'volvió a funcionar'
            : 'responde sin ninguna vacante, y ya se toma como cierto. Las que tenía guardadas quedan cerradas';
          return `${toHtml(name, IN_LIST.other)}: ${what}`;
        }),
      },
    ],
  );
}

interface ListGroup {
  title?: string;
  items: readonly string[];
}

/**
 * With as many items as fit, the first ones first, and no group without them.
 * Every text is already escaped.
 */
function listMessage(
  emoji: string,
  title: string,
  groups: readonly ListGroup[],
  ending?: string,
): string {
  const end = ending ? `\n\n${ending}` : '';
  const maxLength = MAX_LENGTH - REST_LENGTH - end.length;
  let text = `${emoji} <b>${title}</b>`;
  let rest = 0;
  for (const group of groups) {
    let start = group.title ? `\n\n${group.title}\n` : '\n\n';
    for (const item of group.items) {
      const next = `${text}${start}• ${item}`;
      if (next.length <= maxLength) {
        text = next;
        start = '\n';
      } else {
        rest++;
      }
    }
  }
  if (rest === 0) return text + end;
  const verb = rest === 1 ? 'entra' : 'entran';
  return `${text}\n\n… y ${rest} más que no ${verb} en este mensaje${end}`;
}

/** Such as trabajito.com.bo, escaped, to tell apart the links of one job. */
function siteOf(url: string): string {
  const site = URL.parse(url)?.hostname.replace(/^www\./, '') ?? url;
  return toHtml(site, IN_LIST.other);
}

/** `html` is already escaped. */
function link(url: string, html: string): string {
  return `<a href="${escape(url)}">${html}</a>`;
}

/** In one line, escaped, and cut when it is longer than `maxLength`. */
function toHtml(text: string, maxLength: number): string {
  const line = text.replace(/\s+/g, ' ').trim();
  const whole = escape(line);
  if (whole.length <= maxLength) return whole;
  let start = '';
  // By character, so neither an emoji nor an escaped one is cut in two.
  for (const character of line) {
    const next = start + escape(character);
    if (next.length >= maxLength) break;
    start = next;
  }
  return `${start}…`;
}

function escape(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
