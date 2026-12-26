import type { Alert } from '../../domain/alert.js';
import type { AlertedOpening } from '../../domain/opening-alerts.js';
import type {
  DownSource,
  RecoveredSource,
} from '../../domain/source-alerts.js';

/**
 * Telegram counts the characters without the markup. This counts them all, so
 * a message always fits and its links stay far below any other limit.
 */
const MAX_LENGTH = 4096;
/** Room for the line that says how many do not fit in a list. */
const REST_LENGTH = 60;

/** Longest escaped texts of a message with one opening, and of a line. */
const ALONE = { title: 1000, other: 300 };
const IN_LINE = { title: 200, other: 80 };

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
  return [
    `<b>${toHtml(opening.title, ALONE.title)}</b>`,
    company && `Empresa: ${company}`,
    city && `Ciudad: ${city}`,
    `Publicada: ${opening.postedOn}`,
    opening.closesOn && `Cierra: ${opening.closesOn}`,
    `\n${links(opening)}`,
  ]
    .filter(Boolean)
    .join('\n');
}

/** One for each source that publishes the job. */
function links({ url, twins }: AlertedOpening): string {
  if (twins.length === 0) return link(url, 'Ver la publicación original');
  const sites = [url, ...twins.map((twin) => twin.url)].map(siteLink);
  return ['Ver la publicación original en:', ...sites].join('\n• ');
}

function summaryMessage(openings: readonly AlertedOpening[]): string {
  const count = openings.length;
  return listMessage(
    count === 1
      ? 'Hay 1 vacante abierta que puede interesarte'
      : `Hay ${count} vacantes abiertas que pueden interesarte`,
    openings.map(summaryLine),
  );
}

function downMessage(sources: readonly DownSource[]): string {
  const count = sources.length;
  return listMessage(
    count === 1
      ? 'Una fuente de vacantes tiene problemas'
      : `${count} fuentes de vacantes tienen problemas`,
    sources.map(({ name, since, problem }) => {
      const what =
        problem === 'empty'
          ? 'de pronto no muestra ninguna vacante'
          : 'falla al revisarla';
      return `${toHtml(name, IN_LINE.other)}: ${what} (desde el ${since})`;
    }),
    'Mientras tanto pueden faltarte sus vacantes nuevas. Habrá otro aviso cuando se solucione.',
  );
}

function recoveredMessage(sources: readonly RecoveredSource[]): string {
  const count = sources.length;
  return listMessage(
    count === 1
      ? 'Una fuente de vacantes ya no tiene problemas'
      : `${count} fuentes de vacantes ya no tienen problemas`,
    sources.map(({ name, hasOpenings }) => {
      const what = hasOpenings
        ? 'volvió a funcionar'
        : 'responde sin ninguna vacante, y ya se toma como cierto. Las que tenía guardadas quedan cerradas';
      return `${toHtml(name, IN_LINE.other)}: ${what}`;
    }),
  );
}

/** With as many lines as fit. The title and the ending are not escaped. */
function listMessage(
  title: string,
  lines: readonly string[],
  ending?: string,
): string {
  const end = ending ? `\n\n${ending}` : '';
  const maxLength = MAX_LENGTH - REST_LENGTH - end.length;
  let text = `<b>${title}</b>\n`;
  let rest = 0;
  for (const line of lines) {
    const next = `${text}\n• ${line}`;
    if (next.length <= maxLength) text = next;
    else rest++;
  }
  if (rest === 0) return text + end;
  const verb = rest === 1 ? 'entra' : 'entran';
  return `${text}\n\n… y ${rest} más que no ${verb} en este mensaje${end}`;
}

function summaryLine(opening: AlertedOpening): string {
  const title = link(opening.url, toHtml(opening.title, IN_LINE.title));
  const where = [opening.company, opening.city]
    .map((text) => toHtml(text, IN_LINE.other))
    .filter(Boolean)
    .join(', ');
  const closes = opening.closesOn ? `, cierra ${opening.closesOn}` : '';
  const dates = `(publicada ${opening.postedOn}${closes})`;
  const others = opening.twins.map(({ url }) => siteLink(url)).join(' y ');
  return `${title}${where && ` – ${where}`} ${dates}${others && `, también en ${others}`}`;
}

/** Such as trabajito.com.bo, to tell apart the links of one job. */
function siteLink(url: string): string {
  const site = URL.parse(url)?.hostname.replace(/^www\./, '') ?? url;
  return link(url, toHtml(site, IN_LINE.other));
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
