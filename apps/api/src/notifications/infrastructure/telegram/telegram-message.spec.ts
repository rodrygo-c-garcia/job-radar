import { describe, expect, it } from 'vitest';
import type { AlertedMatch } from '../../domain/job-match.js';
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
    title: 'Programador Full Stack',
    company: 'BATEBOL S.A.',
    city: 'Santa Cruz',
    topic: 'development',
    postedOn: '22/12',
    closes: null,
    url: 'https://www.trabajito.com.bo/trabajo/1',
    twins: [],
    match: null,
    ...changes,
  };
}

function matchOf(changes: Partial<AlertedMatch> = {}): AlertedMatch {
  return {
    score: 95,
    level: 'apply',
    met: ['TypeScript', 'React y Next.js', 'PostgreSQL', 'APIs REST'],
    missing: [{ text: 'Supabase', isDesirable: true }],
    brakes: [],
    warnings: [],
    reason: 'Tenés experiencia sólida en TypeScript, React y PostgreSQL.',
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
    expect(alone({ closes: { on: '22/01', daysLeft: 27 } })).toBe(
      [
        '🆕 <b>Programador Full Stack</b>',
        '🏢 BATEBOL S.A.',
        '📍 Santa Cruz',
        '💻 Desarrollo',
        '📅 Publicada el 22/12 · ⏳ Cierra el 22/01 (faltan 27 días)',
        '🤖 Sin puntaje todavía',
        '',
        '🔗 <a href="https://www.trabajito.com.bo/trabajo/1">Ver en trabajito.com.bo</a>',
      ].join('\n'),
    );
  });

  it('leaves out what the source did not publish', () => {
    expect(alone({ company: ' ', city: '' })).toBe(
      [
        '🆕 <b>Programador Full Stack</b>',
        '💻 Desarrollo',
        '📅 Publicada el 22/12',
        '🤖 Sin puntaje todavía',
        '',
        '🔗 <a href="https://www.trabajito.com.bo/trabajo/1">Ver en trabajito.com.bo</a>',
      ].join('\n'),
    );
  });

  it.each([
    [0, 'Cierra HOY', 'cierra HOY'],
    [1, 'Cierra mañana', 'cierra mañana'],
    [2, 'Cierra el 28/12 (faltan 2 días)', 'cierra 28/12'],
  ])('tells how near the closing day is: %i', (daysLeft, long, short) => {
    const closes = { on: '28/12', daysLeft };
    expect(alone({ closes })).toContain(`📅 Publicada el 22/12 · ⏳ ${long}\n`);
    expect(summary([opening({ closes })])).toMatch(
      new RegExp(` · Santa Cruz · ${short}$`),
    );
  });

  it('writes the topic', () => {
    expect(alone({ topic: 'data' })).toContain('\n📊 Datos e IA\n');
    expect(alone({ topic: 'qa' })).toContain('\n🧪 QA\n');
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
    expect(text).toContain('🏢 A &amp; B\n📍 &lt;COCHABAMBA&gt;\n');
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
        expect(text).toContain('https://www.trabajito.com.bo/trabajo/1');
        expect(isEscaped(text)).toBe(true);
        expect(text).not.toMatch(/\p{Surrogate}/u);
      }
    },
  );

  it('writes a summary by groups, the urgent ones first', () => {
    const soon = { on: '26/12', daysLeft: 0 };
    const url = (id: number) => `https://example.com/${id}`;
    expect(
      summary([
        opening({
          title: 'Data Engineer',
          topic: 'data',
          city: '',
          url: url(1),
        }),
        opening({ closes: { on: '22/01', daysLeft: 27 }, url: url(2) }),
        opening({ title: 'Desarrollador Backend', url: url(3) }),
        opening({ title: 'Tester', topic: 'qa', url: url(4) }),
        opening({
          title: 'Desarrollador(a) Full Stack Semi Senior',
          company: 'Conecta Redes',
          closes: soon,
          url: url(5),
        }),
      ]),
    ).toBe(
      [
        '📋 <b>5 vacantes abiertas para vos</b>',
        '',
        '⏰ <b>CIERRAN PRONTO</b>',
        '• <a href="https://example.com/5">Desarrollador(a) Full Stack Semi Senior</a>',
        '   Conecta Redes · Santa Cruz · cierra HOY',
        '',
        '💻 <b>DESARROLLO</b>',
        '• <a href="https://example.com/2">Programador Full Stack</a>',
        '   BATEBOL S.A. · Santa Cruz · cierra 22/01',
        '• <a href="https://example.com/3">Desarrollador Backend</a>',
        '   BATEBOL S.A. · Santa Cruz',
        '',
        '🧪 <b>QA</b>',
        '• <a href="https://example.com/4">Tester</a>',
        '   BATEBOL S.A. · Santa Cruz',
        '',
        '📊 <b>DATOS E IA</b>',
        '• <a href="https://example.com/1">Data Engineer</a>',
        '   BATEBOL S.A.',
      ].join('\n'),
    );
  });

  it('writes a summary of one opening in singular, without empty groups', () => {
    expect(summary([opening({ company: '', city: '' })])).toBe(
      [
        '📋 <b>1 vacante abierta para vos</b>',
        '',
        '💻 <b>DESARROLLO</b>',
        '• <a href="https://www.trabajito.com.bo/trabajo/1">Programador Full Stack</a>',
      ].join('\n'),
    );
  });

  it('says how many do not fit, and never cuts the urgent ones', () => {
    const urgent = { closes: { on: '28/12', daysLeft: 2 }, title: 'Urgente' };
    const openings = Array.from({ length: 104 }, (_, i) =>
      opening({
        topic: i < 52 ? 'development' : 'data',
        url: `https://example.com/trabajo/${i + 1}/`,
        // The last ones of the list.
        ...(i >= 94 && urgent),
      }),
    );
    const text = summary(openings);
    expect(text.length).toBeLessThanOrEqual(MAX);
    expect(text).toMatch(/^📋 <b>104 vacantes abiertas/);
    expect(text.match(/>Urgente</g)).toHaveLength(10);
    const lines = text.split('\n').filter((line) => line.startsWith('• '));
    expect(lines.length).toBeGreaterThan(15);
    // No group is left with only its name.
    expect(text).not.toContain('DATOS E IA');
    expect(text).toMatch(
      new RegExp(
        `BATEBOL S\\.A\\. · Santa Cruz\n\n… y ${104 - lines.length} más que no entran en este mensaje$`,
      ),
    );
  });

  it('skips only the line that is too long', () => {
    const text = summary([
      opening({ url: `https://example.com/${'a'.repeat(MAX)}` }),
      opening({ title: 'Analista BI' }),
    ]);
    expect(text.length).toBeLessThanOrEqual(MAX);
    expect(text).toContain('Analista BI');
    expect(text).toMatch(/\n… y 1 más que no entra en este mensaje$/);
  });

  describe('with a score', () => {
    const scored = (changes?: Partial<AlertedMatch>) =>
      alone({ match: matchOf(changes) });

    it('writes how the opening fits him', () => {
      expect(
        alone({
          title: 'Ingeniero de Software',
          company: 'Glow',
          postedOn: '02/12',
          closes: { on: '02/01', daysLeft: 7 },
          match: matchOf(),
        }),
      ).toBe(
        [
          '🟢 <b>95 · Aplicá ya</b>',
          '<b>Ingeniero de Software</b>',
          '🏢 Glow',
          '📍 Santa Cruz',
          '📅 Publicada el 02/12 · ⏳ Cierra el 02/01 (faltan 7 días)',
          '',
          '✅ Cumplís: TypeScript, React y Next.js, PostgreSQL, APIs REST',
          '⚠️ Te falta: Supabase (deseable)',
          '💬 Tenés experiencia sólida en TypeScript, React y PostgreSQL.',
          '',
          '🔗 <a href="https://www.trabajito.com.bo/trabajo/1">Ver en trabajito.com.bo</a>',
        ].join('\n'),
      );
    });

    it('writes the brakes and the warnings, each in one line', () => {
      expect(
        scored({
          score: 60,
          level: 'try',
          missing: [
            { text: 'Kafka', isDesirable: false },
            { text: 'Redis', isDesirable: true },
          ],
          brakes: [
            'Piden 5 años y tenés 3',
            'El aviso no nombra ninguna tecnología',
          ],
          warnings: ['Hay turnos', 'Pide viajar'],
        }),
      ).toMatch(
        new RegExp(
          [
            '^🟡 <b>60 · Podés intentar</b>\n[^]*',
            '⚠️ Te falta: Kafka, Redis \\(deseable\\)',
            '✋ Piden 5 años y tenés 3 · El aviso no nombra ninguna tecnología',
            '👀 Tené en cuenta: Hay turnos · Pide viajar',
            '💬 Tenés',
          ].join('\n'),
        ),
      );
    });

    it('leaves out what it does not know', () => {
      const text = scored({ met: [], missing: [], reason: ' ' });
      expect(text).toMatch(/Publicada el 22\/12\n\n🔗 [^\n]*$/);
      expect(text).not.toContain('Sin puntaje');
    });

    it('escapes the texts of the AI, in one line', () => {
      const risky = '<b>A</b> &\n "B"';
      const text = scored({
        met: [risky],
        missing: [{ text: risky, isDesirable: false }],
        warnings: [risky],
        reason: risky,
      });
      const escaped = '&lt;b&gt;A&lt;/b&gt; &amp; &quot;B&quot;';
      expect(text.split(escaped)).toHaveLength(5);
      expect(isEscaped(text)).toBe(true);
    });

    it('cuts a long requirement, and says that it is desirable', () => {
      const careers =
        'Licenciatura en Ingeniería de Sistemas, Informática, Ciencias de la Computación, Telecomunicaciones, Electrónica o afines';
      expect(
        scored({ missing: [{ text: careers, isDesirable: true }] }),
      ).toMatch(
        /\n⚠️ Te falta: Licenciatura en Ingeniería de Sistemas[^\n]{0,25}… \(deseable\)\n/,
      );
    });

    it.each(['a', '&', '😀'])(
      'fits in a message with every text as long as possible: "%s"',
      (character) => {
        const long = character.repeat(5000);
        const url = `https://example.com/${'a'.repeat(300)}`;
        const text = alone({
          title: long,
          company: long,
          city: long,
          url,
          twins: [{ id: 2, url }],
          closes: { on: '02/01/2027', daysLeft: 100 },
          match: matchOf({
            met: Array(5).fill(long),
            missing: Array(4).fill({ text: long, isDesirable: true }),
            brakes: ['Piden nivel senior y tenés 3 años de experiencia'],
            warnings: [long, long],
            reason: long,
          }),
        });
        expect(text.length).toBeLessThanOrEqual(MAX);
        expect(isEscaped(text)).toBe(true);
        expect(text.split(`href="${url}"`)).toHaveLength(3);
        expect(text).not.toMatch(/\p{Surrogate}/u);
      },
    );

    it('writes a summary by level, each line with its score first', () => {
      const url = (id: number) => `https://example.com/${id}`;
      const scoredOpening = (
        id: number,
        score: number,
        level: AlertedMatch['level'],
        changes: Partial<AlertedOpening> = {},
      ) =>
        opening({
          title: `Vacante ${id}`,
          url: url(id),
          match: matchOf({ score, level }),
          ...changes,
        });
      expect(
        summary([
          opening({ title: 'Vacante 1', url: url(1) }),
          scoredOpening(2, 60, 'try'),
          scoredOpening(3, 80, 'apply'),
          scoredOpening(4, 95, 'apply', { topic: 'data' }),
          scoredOpening(5, 55, 'try', { closes: { on: '26/12', daysLeft: 0 } }),
        ]),
      ).toBe(
        [
          '📋 <b>5 vacantes abiertas para vos</b>',
          '',
          '⏰ <b>CIERRAN PRONTO</b>',
          '• 55 · <a href="https://example.com/5">Vacante 5</a>',
          '   BATEBOL S.A. · Santa Cruz · cierra HOY',
          '',
          '🟢 <b>APLICÁ YA</b>',
          '• 95 · <a href="https://example.com/4">Vacante 4</a>',
          '   BATEBOL S.A. · Santa Cruz',
          '• 80 · <a href="https://example.com/3">Vacante 3</a>',
          '   BATEBOL S.A. · Santa Cruz',
          '',
          '🟡 <b>PODÉS INTENTAR</b>',
          '• 60 · <a href="https://example.com/2">Vacante 2</a>',
          '   BATEBOL S.A. · Santa Cruz',
          '',
          '🤖 <b>SIN PUNTAJE TODAVÍA</b>',
          '• <a href="https://example.com/1">Vacante 1</a>',
          '   BATEBOL S.A. · Santa Cruz',
        ].join('\n'),
      );
    });

    it('says how many do not fit in a summary, the worst ones first', () => {
      const openings = Array.from({ length: 80 }, (_, index) =>
        opening({
          url: `https://example.com/trabajo/${index}`,
          match:
            index < 40
              ? matchOf({ score: 60, level: 'try' })
              : matchOf({ score: 90 }),
        }),
      );
      const text = summary(openings);
      const lines = text.split('\n').filter((line) => line.startsWith('• '));
      expect(text.length).toBeLessThanOrEqual(MAX);
      expect(lines.length).toBeGreaterThan(15);
      expect(lines.every((line) => line.startsWith('• 90 · '))).toBe(true);
      expect(text).toContain(`… y ${80 - lines.length} más que no entran`);
    });
  });

  describe('of a job in two sources', () => {
    const analyst = opening({
      title: 'Senior Data Analyst',
      company: 'NEXOCORP',
      city: 'Santa Cruz de la Sierra',
      topic: 'data',
      closes: { on: '16/01/2027', daysLeft: 21 },
      url: 'https://nexocorp.evaluar.com/trabajo/senior-data-analyst/',
      twins: [{ id: 2, url: 'https://www.trabajito.com.bo/trabajo/K62Y' }],
    });

    it('writes one link for each site', () => {
      expect(alone(analyst)).toBe(
        [
          '🆕 <b>Senior Data Analyst</b>',
          '🏢 NEXOCORP',
          '📍 Santa Cruz de la Sierra',
          '📊 Datos e IA',
          '📅 Publicada el 22/12 · ⏳ Cierra el 16/01/2027 (faltan 21 días)',
          '🤖 Sin puntaje todavía',
          '',
          '🔗 <a href="https://nexocorp.evaluar.com/trabajo/senior-data-analyst/">Ver en nexocorp.evaluar.com</a>',
          '🔗 <a href="https://www.trabajito.com.bo/trabajo/K62Y">Ver en trabajito.com.bo</a>',
        ].join('\n'),
      );
    });

    it('is one opening of a summary, with the other link too', () => {
      expect(summary([analyst])).toBe(
        [
          '📋 <b>1 vacante abierta para vos</b>',
          '',
          '📊 <b>DATOS E IA</b>',
          '• <a href="https://nexocorp.evaluar.com/trabajo/senior-data-analyst/">Senior Data Analyst</a>',
          '   NEXOCORP · Santa Cruz de la Sierra · cierra 16/01/2027 · también en <a href="https://www.trabajito.com.bo/trabajo/K62Y">trabajito.com.bo</a>',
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

    it('fits in a message, and never cuts an opening in two', () => {
      const text = summary(Array.from({ length: 60 }, () => analyst));
      expect(text.length).toBeLessThanOrEqual(MAX);
      const lines = text.split('\n').filter((line) => line.startsWith('• '));
      expect(text.match(/trabajito\.com\.bo<\/a>\n/g)).toHaveLength(
        lines.length,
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
          '⚠️ <b>2 fuentes de vacantes tienen problemas</b>',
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
          '✅ <b>2 fuentes de vacantes ya no tienen problemas</b>',
          '',
          '• banco.example.com: volvió a funcionar',
          '• otra.example.com: responde sin ninguna vacante, y ya se toma como cierto. Las que tenía guardadas quedan cerradas',
        ].join('\n'),
      );
    });

    it('writes one source in singular', () => {
      expect(downText(down())).toMatch(
        /^⚠️ <b>Una fuente de vacantes tiene problemas<\/b>\n/,
      );
      expect(recoveredText(recovered())).toMatch(
        /^✅ <b>Una fuente de vacantes ya no tiene problemas<\/b>\n/,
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
