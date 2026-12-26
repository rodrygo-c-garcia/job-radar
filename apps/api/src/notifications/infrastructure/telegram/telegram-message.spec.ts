import { describe, expect, it } from 'vitest';
import type { AlertedOpening } from '../../domain/opening-alerts.js';
import { toTelegramMessage } from './telegram-message.js';

const MAX = 4096;

function opening(changes: Partial<AlertedOpening> = {}): AlertedOpening {
  return {
    id: 1,
    title: 'DESARROLLADOR DE SOFTWARE',
    company: 'BANCO INVENTADO',
    city: 'SANTA CRUZ DE LA SIERRA',
    postedOn: '12/05/2026',
    closesOn: null,
    url: 'https://example.com/trabajo/1/',
    ...changes,
  };
}

const alone = (changes?: Partial<AlertedOpening>) =>
  toTelegramMessage({ kind: 'opening', openings: [opening(changes)] });
const summary = (openings: AlertedOpening[]) =>
  toTelegramMessage({ kind: 'summary', openings });

/** Whether every & starts one of the entities that Telegram knows. */
const isEscaped = (text: string) => !/&(?!(lt|gt|amp|quot);)/.test(text);

describe('toTelegramMessage', () => {
  it('writes everything about one opening', () => {
    expect(alone({ closesOn: '01/04/2027' })).toBe(
      [
        '<b>DESARROLLADOR DE SOFTWARE</b>',
        'Empresa: BANCO INVENTADO',
        'Ciudad: SANTA CRUZ DE LA SIERRA',
        'Publicada: 12/05/2026',
        'Cierra: 01/04/2027',
        '',
        '<a href="https://example.com/trabajo/1/">Ver la publicación original</a>',
      ].join('\n'),
    );
  });

  it('leaves out what the source did not publish', () => {
    expect(alone({ company: ' ' })).toBe(
      [
        '<b>DESARROLLADOR DE SOFTWARE</b>',
        'Ciudad: SANTA CRUZ DE LA SIERRA',
        'Publicada: 12/05/2026',
        '',
        '<a href="https://example.com/trabajo/1/">Ver la publicación original</a>',
      ].join('\n'),
    );
  });

  it('escapes the text of the sites, also inside the link', () => {
    const risky = {
      title: '<b>Java</b> & "SQL" &lt;',
      company: 'A & B',
      city: '<COCHABAMBA>',
      url: 'https://example.com/?a=1&b="><i>',
    };
    const text = alone(risky);
    expect(text).toContain(
      '<b>&lt;b&gt;Java&lt;/b&gt; &amp; &quot;SQL&quot; &amp;lt;</b>',
    );
    expect(text).toContain('Empresa: A &amp; B\nCiudad: &lt;COCHABAMBA&gt;\n');
    expect(text).toContain(
      '<a href="https://example.com/?a=1&amp;b=&quot;&gt;&lt;i&gt;">',
    );
    expect(summary([opening(risky)])).toContain(
      '<a href="https://example.com/?a=1&amp;b=&quot;&gt;&lt;i&gt;">&lt;b&gt;Java',
    );
  });

  it('keeps each text in one line', () => {
    expect(alone({ title: ' JEFE\n DE   QA ' })).toContain('<b>JEFE DE QA</b>');
  });

  it.each(['a', '&', '"', '😀'])(
    'cuts a title of 5000 "%s" without breaking it',
    (character) => {
      const title = character.repeat(5000);
      for (const text of [alone({ title }), summary([opening({ title })])]) {
        expect(text.length).toBeLessThanOrEqual(MAX);
        expect(text).toContain('…<');
        expect(text).toContain('https://example.com/trabajo/1/');
        expect(isEscaped(text)).toBe(true);
        expect(text).not.toMatch(/\p{Surrogate}/u);
      }
    },
  );

  it('writes a line for each opening of a summary', () => {
    expect(
      summary([
        opening(),
        opening({
          title: 'ANALISTA QA',
          city: '',
          closesOn: '01/04/2027',
          url: 'https://example.com/trabajo/2/',
        }),
      ]),
    ).toBe(
      [
        '<b>Hay 2 vacantes abiertas que pueden interesarte</b>',
        '',
        '• <a href="https://example.com/trabajo/1/">DESARROLLADOR DE SOFTWARE</a> – BANCO INVENTADO, SANTA CRUZ DE LA SIERRA (publicada 12/05/2026)',
        '• <a href="https://example.com/trabajo/2/">ANALISTA QA</a> – BANCO INVENTADO (publicada 12/05/2026, cierra 01/04/2027)',
      ].join('\n'),
    );
  });

  it('writes a summary of one opening in singular', () => {
    expect(summary([opening()])).toMatch(
      /^<b>Hay 1 vacante abierta que puede interesarte<\/b>\n/,
    );
  });

  it('says how many openings of a summary do not fit', () => {
    const openings = Array.from({ length: 104 }, (_, i) =>
      opening({ id: i + 1, url: `https://example.com/trabajo/${i + 1}/` }),
    );
    const text = summary(openings);
    expect(text.length).toBeLessThanOrEqual(MAX);
    expect(text).toMatch(/^<b>Hay 104 vacantes abiertas/);
    const lines = text.split('\n').filter((line) => line.startsWith('• '));
    expect(lines.length).toBeGreaterThan(15);
    expect(text.split('\n').at(-1)).toBe(
      `… y ${104 - lines.length} más que no entran en este mensaje`,
    );
  });

  it('skips only the line that is too long', () => {
    const text = summary([
      opening({ url: `https://example.com/${'a'.repeat(MAX)}` }),
      opening({ title: 'ANALISTA QA' }),
    ]);
    expect(text.length).toBeLessThanOrEqual(MAX);
    expect(text).toContain('ANALISTA QA');
    expect(text).toMatch(/\n… y 1 más que no entra en este mensaje$/);
  });
});
