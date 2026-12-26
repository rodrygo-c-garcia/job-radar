import type {
  AlertedOpening,
  OpeningAlert,
} from '../../domain/opening-alerts.js';

/**
 * Telegram counts the characters without the markup. This counts them all, so
 * a message always fits and its links stay far below any other limit.
 */
const MAX_LENGTH = 4096;
/** Room for the last line of a summary, when some openings do not fit. */
const REST_LENGTH = 60;

/** Longest escaped texts of a message with one opening, and of a line. */
const ALONE = { title: 1000, other: 300 };
const IN_LINE = { title: 200, other: 80 };

/** The text of an alert, in the HTML that Telegram understands. */
export function toTelegramMessage(alert: OpeningAlert): string {
  return alert.kind === 'opening'
    ? openingMessage(alert.openings[0])
    : summaryMessage(alert.openings);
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
    `\n${link(opening.url, 'Ver la publicación original')}`,
  ]
    .filter(Boolean)
    .join('\n');
}

function summaryMessage(openings: readonly AlertedOpening[]): string {
  const count = openings.length;
  let text =
    count === 1
      ? '<b>Hay 1 vacante abierta que puede interesarte</b>\n'
      : `<b>Hay ${count} vacantes abiertas que pueden interesarte</b>\n`;
  let rest = 0;
  for (const opening of openings) {
    const line = `\n${summaryLine(opening)}`;
    if (text.length + line.length + REST_LENGTH <= MAX_LENGTH) text += line;
    else rest++;
  }
  if (rest === 0) return text;
  const verb = rest === 1 ? 'entra' : 'entran';
  return `${text}\n\n… y ${rest} más que no ${verb} en este mensaje`;
}

function summaryLine(opening: AlertedOpening): string {
  const title = link(opening.url, toHtml(opening.title, IN_LINE.title));
  const where = [opening.company, opening.city]
    .map((text) => toHtml(text, IN_LINE.other))
    .filter(Boolean)
    .join(', ');
  const closes = opening.closesOn ? `, cierra ${opening.closesOn}` : '';
  const dates = `(publicada ${opening.postedOn}${closes})`;
  return `• ${title}${where && ` – ${where}`} ${dates}`;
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
