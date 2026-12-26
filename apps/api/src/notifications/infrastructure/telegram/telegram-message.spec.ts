import { describe, expect, it } from 'vitest';
import type { AlertedOpening } from '../../domain/opening-alerts.js';
import type {
  DownSource,
  RecoveredSource,
} from '../../domain/source-alerts.js';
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
    twins: [],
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

  describe('of a job in two sources', () => {
    const analyst = opening({
      title: 'SENIOR DATA ANALYST',
      company: 'NEXOCORP',
      closesOn: '16/01/2027',
      url: 'https://nexocorp.evaluar.com/trabajo/senior-data-analyst/',
      twins: [
        {
          id: 2,
          url: 'https://www.trabajito.com.bo/trabajo/santa-cruz/senior-data-analyst-farmacorp-K62Y',
        },
      ],
    });

    it('writes both links, each one with its site', () => {
      expect(alone(analyst)).toBe(
        [
          '<b>SENIOR DATA ANALYST</b>',
          'Empresa: NEXOCORP',
          'Ciudad: SANTA CRUZ DE LA SIERRA',
          'Publicada: 12/05/2026',
          'Cierra: 16/01/2027',
          '',
          'Ver la publicación original en:',
          '• <a href="https://nexocorp.evaluar.com/trabajo/senior-data-analyst/">nexocorp.evaluar.com</a>',
          '• <a href="https://www.trabajito.com.bo/trabajo/santa-cruz/senior-data-analyst-farmacorp-K62Y">trabajito.com.bo</a>',
        ].join('\n'),
      );
    });

    it('writes one line of a summary and counts it as one', () => {
      expect(summary([analyst])).toBe(
        [
          '<b>Hay 1 vacante abierta que puede interesarte</b>',
          '',
          '• <a href="https://nexocorp.evaluar.com/trabajo/senior-data-analyst/">SENIOR DATA ANALYST</a> – NEXOCORP, SANTA CRUZ DE LA SIERRA (publicada 12/05/2026, cierra 16/01/2027), también en <a href="https://www.trabajito.com.bo/trabajo/santa-cruz/senior-data-analyst-farmacorp-K62Y">trabajito.com.bo</a>',
        ].join('\n'),
      );
    });

    it('escapes both links', () => {
      const url = 'https://example.com/?a=1&b="><i>';
      const risky = { url, twins: [{ id: 2, url }] };
      const escaped =
        'href="https://example.com/?a=1&amp;b=&quot;&gt;&lt;i&gt;"';
      for (const text of [alone(risky), summary([opening(risky)])]) {
        expect(text.split(escaped)).toHaveLength(3);
      }
    });

    it('fits in a message, and never cuts a line in two', () => {
      const text = summary(Array.from({ length: 60 }, () => analyst));
      expect(text.length).toBeLessThanOrEqual(MAX);
      const lines = text.split('\n').filter((line) => line.startsWith('• '));
      expect(lines.every((line) => line.endsWith('trabajito.com.bo</a>'))).toBe(
        true,
      );
      expect(text).toContain(`… y ${60 - lines.length} más que no entran`);
    });
  });

  describe('of sources', () => {
    const down = (changes: Partial<DownSource> = {}): DownSource => ({
      sourceId: 'test:a',
      incidentId: 1,
      name: 'banco.example.com',
      since: '10/03/2026 07:00',
      problem: 'failed',
      ...changes,
    });
    const recovered = (
      changes: Partial<RecoveredSource> = {},
    ): RecoveredSource => ({
      sourceId: 'test:a',
      incidentId: 1,
      name: 'banco.example.com',
      hasOpenings: true,
      ...changes,
    });
    const downText = (...sources: DownSource[]) =>
      toTelegramMessage({ kind: 'source-down', sources });
    const recoveredText = (...sources: RecoveredSource[]) =>
      toTelegramMessage({ kind: 'source-recovered', sources });

    it('writes what is wrong with each source that is down', () => {
      expect(
        downText(
          down(),
          down({
            name: 'otra.example.com',
            since: '09/03/2026 19:00',
            problem: 'empty',
          }),
        ),
      ).toBe(
        [
          '<b>2 fuentes de vacantes tienen problemas</b>',
          '',
          '• banco.example.com: falla al revisarla (desde el 10/03/2026 07:00)',
          '• otra.example.com: de pronto no muestra ninguna vacante (desde el 09/03/2026 19:00)',
          '',
          'Mientras tanto pueden faltarte sus vacantes nuevas. Habrá otro aviso cuando se solucione.',
        ].join('\n'),
      );
    });

    it('writes each source that recovered, also one left without openings', () => {
      expect(
        recoveredText(
          recovered(),
          recovered({ name: 'otra.example.com', hasOpenings: false }),
        ),
      ).toBe(
        [
          '<b>2 fuentes de vacantes ya no tienen problemas</b>',
          '',
          '• banco.example.com: volvió a funcionar',
          '• otra.example.com: responde sin ninguna vacante, y ya se toma como cierto. Las que tenía guardadas quedan cerradas',
        ].join('\n'),
      );
    });

    it('writes one source in singular', () => {
      expect(downText(down())).toMatch(
        /^<b>Una fuente de vacantes tiene problemas<\/b>\n/,
      );
      expect(recoveredText(recovered())).toMatch(
        /^<b>Una fuente de vacantes ya no tiene problemas<\/b>\n/,
      );
    });

    it('escapes the names', () => {
      const name = 'A & B <i>';
      for (const text of [
        downText(down({ name })),
        recoveredText(recovered({ name })),
      ]) {
        expect(text).toContain('• A &amp; B &lt;i&gt;: ');
      }
    });

    it('fits in a message, and keeps its last line', () => {
      const text = downText(...Array.from({ length: 200 }, () => down()));
      expect(text.length).toBeLessThanOrEqual(MAX);
      expect(text).toMatch(/\n… y \d+ más que no entran en este mensaje\n/);
      expect(text).toMatch(/cuando se solucione\.$/);
    });
  });
});
