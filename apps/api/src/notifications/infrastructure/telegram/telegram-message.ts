import type { Alert } from '../../domain/alert.js';
import type { AlertedMatch, AlertLevel } from '../../domain/job-match.js';
import type { ClosingDay, PostedDay } from '../../domain/la-paz-time.js';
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
 * a message always fits.
 */
const MAX_LENGTH = 4096;
/** Each bold, italic, link or quote is one. Telegram ignores the ones after. */
const MAX_ENTITIES = 100;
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

/** A button under the message that opens an address. Its text is not HTML. */
export interface TelegramButton {
  text: string;
  url: string;
}

/** An alert, in the HTML that Telegram understands. */
export interface TelegramMessage {
  text: string;
  /** One row for each one. */
  buttons: TelegramButton[];
  /** The same text, to send without buttons: it has their links. */
  textWithLinks: string;
}

export function toTelegramMessage(alert: Alert): TelegramMessage {
  switch (alert.kind) {
    case 'opening':
      return openingMessage(alert.openings[0]);
    case 'summary':
      return withoutButtons(summaryText(alert.openings));
    case 'source-down':
      return withoutButtons(downText(alert.sources));
    case 'source-recovered':
      return withoutButtons(recoveredText(alert.sources));
  }
}

function withoutButtons(text: string): TelegramMessage {
  return { text, buttons: [], textWithLinks: text };
}

function openingMessage(opening: AlertedOpening): TelegramMessage {
  const text = openingText(opening);
  // One for each source that publishes the job.
  const links = [opening, ...opening.twins].map(({ url }) => ({
    url,
    button: toButton(url),
  }));
  return {
    text: withLinks(
      text,
      links.filter(({ button }) => !button).map(({ url }) => url),
    ),
    buttons: links.flatMap(({ button }) => button ?? []),
    textWithLinks: withLinks(
      text,
      links.map(({ url }) => url),
    ),
  };
}

/** Null when Telegram would refuse the address. */
function toButton(url: string): TelegramButton | null {
  const address = URL.parse(url);
  if (!address || !/^https?:$/.test(address.protocol)) return null;
  const site = cut(siteOf(url), IN_LIST.other);
  return { text: `Ver el aviso en ${site}`, url: address.href };
}

/** With a line for each address at the end, if it fits. */
function withLinks(text: string, urls: readonly string[]): string {
  let whole = text;
  let start = '\n\n';
  for (const url of urls) {
    const site = toHtml(siteOf(url), IN_LIST.other);
    const next = `${whole}${start}🔗 ${link(url, `Ver en ${site}`)}`;
    if (!fits(next)) continue;
    whole = next;
    start = '\n';
  }
  return whole;
}

function openingText(opening: AlertedOpening): string {
  const { match, closes, posted } = opening;
  const company = toHtml(opening.company, ALONE.other);
  const city = toHtml(opening.city, ALONE.other);
  const topic = TOPICS[opening.topic];
  return joinBlocks([
    match ? scoreLine(match) : headerWithoutScore(posted),
    joinLines([
      `<b>${toHtml(opening.title, ALONE.title)}</b>`,
      company && `🏢 ${company}`,
      city && `📍 ${city}`,
      !match && `${topic.emoji} ${topic.name}`,
      closes && `⏳ Cierra ${closingDay(closes)}`,
      postedLine(posted),
    ]),
    ...(match
      ? matchBlocks(match)
      : [`${WITHOUT_SCORE.emoji} <i>${WITHOUT_SCORE.name}</i>`]),
  ]);
}

/** It is new for him, but not always for its site. */
function headerWithoutScore(posted: PostedDay | null): string {
  return posted?.isRecent
    ? '🆕 <b>VACANTE NUEVA</b>'
    : '🔎 <b>VACANTE ENCONTRADA</b>';
}

function postedLine(posted: PostedDay | null): string {
  if (!posted) return '🗓 No dice cuándo se publicó';
  const line = `${postedEmoji(posted)} Publicada <b>${posted.ago}</b>`;
  return posted.on ? `${line}, el ${posted.on}` : line;
}

function postedEmoji({ isRecent }: PostedDay): string {
  return isRecent ? '🆕' : '🗓';
}

function scoreLine({ score, level }: AlertedMatch): string {
  const { emoji, name } = LEVELS[level];
  return `${emoji} <b>${score} · ${name.toUpperCase()}</b>`;
}

/** How the job fits him. A block is empty without anything to say. */
function matchBlocks(match: AlertedMatch): string[] {
  const { requirement, warning, reason } = OF_MATCH;
  const why = toHtml(match.reason, reason);
  return [
    quotedList(
      '✅ <b>Cumplís</b>',
      match.met.map((text) => toHtml(text, requirement)),
    ),
    quotedList(
      '🧩 <b>Te falta</b>',
      match.missing.map(
        ({ text, isDesirable }) =>
          toHtml(text, requirement) + (isDesirable ? ' <i>(deseable)</i>' : ''),
      ),
    ),
    joinLines(match.brakes.map((text) => `✋ ${toHtml(text, warning)}`)),
    quotedList(
      '👀 <b>Tené en cuenta</b>',
      match.warnings.map((text) => toHtml(text, warning)),
    ),
    why && `💬 <i>${why}</i>`,
  ];
}

/** The items are already escaped. */
function quotedList(title: string, items: readonly string[]): string {
  if (items.length === 0) return '';
  const lines = items.map((item) => `• ${item}`);
  return `${title}\n<blockquote>${joinLines(lines)}</blockquote>`;
}

type Part = string | false | null;

/** Without the empty ones. */
function joinLines(lines: readonly Part[]): string {
  return lines.filter(Boolean).join('\n');
}

/** With an empty line between them, and without the empty ones. */
function joinBlocks(blocks: readonly Part[]): string {
  return blocks.filter(Boolean).join('\n\n');
}

function closingDay({ on, daysLeft }: ClosingDay): string {
  return nearDay(daysLeft) ?? `<b>el ${on}</b>, en ${daysLeft} días`;
}

/** Null when the day is not so near that it has a name. */
function nearDay(daysLeft: number): string | null {
  if (daysLeft === 0) return '<b>HOY</b>';
  return daysLeft === 1 ? '<b>mañana</b>' : null;
}

function summaryText(openings: readonly AlertedOpening[]): string {
  const count = openings.length;
  return listText(
    `📡 <b>${count === 1 ? '1 vacante' : `${count} vacantes`} para vos</b>`,
    // The urgent ones go first, so they are never the ones that do not fit.
    groupSummary(openings).map((group) => {
      const { emoji, name } = GROUPS[group.name];
      return {
        title: `${emoji} <b>${name.toUpperCase()}</b>`,
        items: group.openings.map(summaryItem),
      };
    }),
    'Tocá un título para abrir el aviso.',
  );
}

/** The score and the title, and then a line for each kind of detail. */
function summaryItem(opening: AlertedOpening): string {
  const { closes, match, posted, twins } = opening;
  const place = [opening.company, opening.city]
    .map((text) => toHtml(text, IN_LIST.other))
    .filter(Boolean)
    .join(' · ');
  const brakes = match?.brakes
    .map((text) => toHtml(text, OF_MATCH.warning))
    .join(' · ');
  const others = twins
    .map(({ url }) => link(url, toHtml(siteOf(url), IN_LIST.other)))
    .join(' y ');
  const score = match ? `<b>${match.score}</b> · ` : '';
  return joinLines([
    score + link(opening.url, toHtml(opening.title, IN_LIST.title)),
    place,
    // Not in bold, which would leave room for fewer openings.
    posted && `${postedEmoji(posted)} Publicada ${posted.ago}`,
    closes && `⏳ Cierra ${nearDay(closes.daysLeft) ?? `el ${closes.on}`}`,
    !!brakes && `✋ ${brakes}`,
    others && `🔗 También en ${others}`,
  ]);
}

function downText(sources: readonly DownSource[]): string {
  const count = sources.length;
  const title =
    count === 1
      ? 'Una fuente de vacantes tiene problemas'
      : `${count} fuentes de vacantes tienen problemas`;
  return listText(
    `🔌 <b>${title}</b>`,
    [
      {
        items: sources.map(({ name, since, problem }) => {
          const what =
            problem === 'empty'
              ? 'De pronto no muestra ninguna vacante'
              : 'Falla al revisarla';
          return sourceItem(name, `${what}, desde el ${since}`);
        }),
      },
    ],
    'Mientras tanto pueden faltarte sus vacantes nuevas. Habrá otro aviso cuando se solucione.',
  );
}

function recoveredText(sources: readonly RecoveredSource[]): string {
  const count = sources.length;
  const title =
    count === 1
      ? 'Una fuente de vacantes ya no tiene problemas'
      : `${count} fuentes de vacantes ya no tienen problemas`;
  return listText(`✅ <b>${title}</b>`, [
    {
      items: sources.map(({ name, hasOpenings }) =>
        sourceItem(
          name,
          hasOpenings
            ? 'Volvió a funcionar'
            : 'Responde sin ninguna vacante, y ya se toma como cierto. Las que tenía guardadas quedan cerradas',
        ),
      ),
    },
  ]);
}

function sourceItem(name: string, what: string): string {
  return `<b>${toHtml(name, IN_LIST.other)}</b>\n${what}`;
}

interface ListGroup {
  title?: string;
  items: readonly string[];
}

/**
 * A quote for each group, with as many items as fit, the first ones first, and
 * no group without them. Every text is already escaped.
 */
function listText(
  title: string,
  groups: readonly ListGroup[],
  ending?: string,
): string {
  const end = ending ? `\n\n<i>${ending}</i>` : '';
  let text = title;
  let rest = 0;
  for (const group of groups) {
    let start = `\n\n${group.title ? `${group.title}\n` : ''}<blockquote>`;
    let close = '';
    for (const item of group.items) {
      const next = `${text}${start}${item}`;
      // The quote is closed before it is measured, so it never stays open.
      if (fits(`${next}</blockquote>${end}`, MAX_LENGTH - REST_LENGTH)) {
        text = next;
        start = '\n\n';
        close = '</blockquote>';
      } else {
        rest++;
      }
    }
    text += close;
  }
  if (rest === 0) return text + end;
  const verb = rest === 1 ? 'entra' : 'entran';
  return `${text}\n\n… y ${rest} más que no ${verb} en este mensaje${end}`;
}

function fits(html: string, maxLength = MAX_LENGTH): boolean {
  // Every text is escaped, so each < starts a tag.
  const entities = html.match(/<[a-z]/g)?.length ?? 0;
  return html.length <= maxLength && entities <= MAX_ENTITIES;
}

/** Such as trabajito.com.bo, to tell apart the links of one job. */
function siteOf(url: string): string {
  return URL.parse(url)?.hostname.replace(/^www\./, '') || url;
}

/** `html` is already escaped. */
function link(url: string, html: string): string {
  return `<a href="${escape(url)}">${html}</a>`;
}

/** In one line, escaped, and cut when it is longer than `maxLength`. */
function toHtml(text: string, maxLength: number): string {
  return cut(text.replace(/\s+/g, ' ').trim(), maxLength, escape);
}

/** `write` is how each character is written, which can make it longer. */
function cut(
  text: string,
  maxLength: number,
  write = (part: string) => part,
): string {
  const whole = write(text);
  if (whole.length <= maxLength) return whole;
  let start = '';
  // By character, so neither an emoji nor an escaped one is cut in two.
  for (const character of text) {
    const next = start + write(character);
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
