import { describe, expect, it } from 'vitest';
import type { AlertedMatch } from '../../domain/job-match.js';
import type { AlertedOpening } from '../../domain/opening-alerts.js';
import type {
  DownSource,
  RecoveredSource,
} from '../../domain/source-alerts.js';
import { toTelegramMessage } from './telegram-message.js';

const MAX = 4096;

const RECENT = { ago: 'hace 4 días', on: '22/12', isRecent: true };
const OLD = { ago: 'hace 1 mes', on: '24/11', isRecent: false };

function opening(changes: Partial<AlertedOpening> = {}): AlertedOpening {
  return {
    id: 1,
    title: 'Programador Full Stack',
    company: 'BATEBOL S.A.',
    city: 'Santa Cruz',
    topic: 'development',
    posted: RECENT,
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

const messageOf = (changes?: Partial<AlertedOpening>) =>
  toTelegramMessage({ kind: 'opening', openings: [opening(changes)] });
const alone = (changes?: Partial<AlertedOpening>) => messageOf(changes).text;
const summary = (openings: AlertedOpening[]) =>
  toTelegramMessage({ kind: 'summary', openings }).text;

/** Whether every & starts one of the entities that Telegram knows. */
const isEscaped = (text: string) => !/&(?!(lt|gt|amp|quot);)/.test(text);

/** Each bold, italic, link and quote. */
const entitiesIn = (text: string) => text.match(/<[a-z]/g)?.length ?? 0;

/** What Telegram needs to take a text, with every tag closed in its order. */
function expectToFit(text: string) {
  expect(text.length).toBeLessThanOrEqual(MAX);
  expect(entitiesIn(text)).toBeLessThanOrEqual(100);
  expect(isEscaped(text)).toBe(true);
  expect(text).not.toMatch(/\p{Surrogate}/u);
  const open: string[] = [];
  for (const [, end, name = ''] of text.matchAll(/<(\/?)([a-z]+)[^>]*>/g)) {
    if (end) expect(open.pop()).toBe(name);
    else open.push(name);
  }
  expect(open).toEqual([]);
}

/** The titles of a summary. */
const itemsOf = (text: string) =>
  text
    .split('\n')
    .filter((line) =>
      /^(<blockquote>)?(<b>\d+<\/b> · )?<a href="[^"]*">/.test(line),
    );

describe('toTelegramMessage', () => {
  it('writes everything about one opening', () => {
    expect(messageOf({ closes: { on: '22/01', daysLeft: 27 } })).toMatchObject({
      text: [
        '🆕 <b>VACANTE NUEVA</b>',
        '',
        '<b>Programador Full Stack</b>',
        '🏢 BATEBOL S.A.',
        '📍 Santa Cruz',
        '💻 Desarrollo',
        '⏳ Cierra <b>el 22/01</b>, en 27 días',
        '🆕 Publicada <b>hace 4 días</b>, el 22/12',
        '',
        '🤖 <i>Sin puntaje todavía</i>',
      ].join('\n'),
      buttons: [
        {
          text: 'Ver el aviso en trabajito.com.bo',
          url: 'https://www.trabajito.com.bo/trabajo/1',
        },
      ],
    });
  });

  it('leaves out what the source did not publish', () => {
    expect(alone({ company: ' ', city: '' })).toBe(
      [
        '🆕 <b>VACANTE NUEVA</b>',
        '',
        '<b>Programador Full Stack</b>',
        '💻 Desarrollo',
        '🆕 Publicada <b>hace 4 días</b>, el 22/12',
        '',
        '🤖 <i>Sin puntaje todavía</i>',
      ].join('\n'),
    );
  });

  it.each([
    ['a recent day', RECENT, '🆕 Publicada <b>hace 4 días</b>, el 22/12'],
    ['an old day', OLD, '🗓 Publicada <b>hace 1 mes</b>, el 24/11'],
    [
      'today',
      { ago: 'hoy', on: null, isRecent: true },
      '🆕 Publicada <b>hoy</b>',
    ],
    ['no day', null, '🗓 No dice cuándo se publicó'],
  ])('tells the age next to the closing day, with %s', (_, posted, line) => {
    const closes = { on: '22/01', daysLeft: 27 };
    for (const match of [null, matchOf()]) {
      expect(alone({ posted, match })).toContain(`\n${line}\n\n`);
      expect(alone({ posted, match, closes })).toContain(
        `\n⏳ Cierra <b>el 22/01</b>, en 27 días\n${line}\n\n`,
      );
      expect(alone({ posted, match }).match(/public/gi)).toHaveLength(1);
    }
  });

  it('says that an opening without a score is new only when it is recent', () => {
    const header = (posted: AlertedOpening['posted']) =>
      alone({ posted }).split('\n')[0];
    expect(header(RECENT)).toBe('🆕 <b>VACANTE NUEVA</b>');
    expect(header(OLD)).toBe('🔎 <b>VACANTE ENCONTRADA</b>');
    expect(header(null)).toBe('🔎 <b>VACANTE ENCONTRADA</b>');
  });

  it('tells the age in a summary without entities, or nothing without a day', () => {
    const item = (posted: AlertedOpening['posted']) =>
      summary([opening({ posted, closes: { on: '22/01', daysLeft: 27 } })]);
    const without = item(null);
    expect(without).toContain('Santa Cruz\n⏳ Cierra el 22/01</blockquote>');
    expect(item(RECENT)).toBe(
      without.replace('\n⏳', '\n🆕 Publicada hace 4 días\n⏳'),
    );
    expect(item(OLD)).toBe(
      without.replace('\n⏳', '\n🗓 Publicada hace 1 mes\n⏳'),
    );
  });

  it.each([
    [0, '<b>HOY</b>', '<b>HOY</b>'],
    [1, '<b>mañana</b>', '<b>mañana</b>'],
    [2, '<b>el 28/12</b>, en 2 días', 'el 28/12'],
  ])('tells how near the closing day is: %i', (daysLeft, long, short) => {
    const closes = { on: '28/12', daysLeft };
    expect(alone({ closes })).toContain(`\n⏳ Cierra ${long}\n🆕 `);
    expect(summary([opening({ closes })])).toContain(
      `Santa Cruz\n🆕 Publicada hace 4 días\n⏳ Cierra ${short}</blockquote>`,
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
    const { text, textWithLinks } = messageOf(risky);
    expect(text).toContain(
      '<b>&lt;b&gt;Java&lt;/b&gt; &amp; &quot;SQL&quot; &amp;lt;</b>',
    );
    expect(text).toContain('🏢 A &amp; B\n📍 &lt;COCHABAMBA&gt;\n');
    expect(textWithLinks).toContain(
      '<a href="https://example.com/?a=1&amp;b=&quot;&gt;&lt;i&gt;">',
    );
    expect(summary([opening(risky)])).toContain(
      '<a href="https://example.com/?a=1&amp;b=&quot;&gt;&lt;i&gt;">&lt;b&gt;Java',
    );
  });

  it('does not escape a button, which is not HTML', () => {
    const url = 'https://a&b.example.com/?a=1&b=2';
    expect(messageOf({ url }).buttons).toEqual([
      { text: 'Ver el aviso en a&b.example.com', url },
    ]);
  });

  it('names Get on Board, as its terms ask', () => {
    const url = 'https://www.getonbrd.com/jobs/desarrollador-java';
    const { buttons, textWithLinks } = messageOf({ url });
    expect(buttons).toEqual([{ text: 'Ver el aviso en getonbrd.com', url }]);
    expect(textWithLinks).toContain(`<a href="${url}">Ver en getonbrd.com</a>`);
  });

  it('has the same text with the links in it, for a chat without buttons', () => {
    const { text, textWithLinks } = messageOf();
    expect(textWithLinks).toBe(
      `${text}\n\n🔗 <a href="https://www.trabajito.com.bo/trabajo/1">Ver en trabajito.com.bo</a>`,
    );
  });

  it.each(['not an address', 'ftp://example.com/1', '/trabajo/1', 'https://'])(
    'writes a link in the text when a button cannot open "%s"',
    (url) => {
      const good = 'https://example.com/2';
      const { text, buttons, textWithLinks } = messageOf({
        url,
        twins: [{ id: 2, url: good }],
      });
      expect(buttons).toEqual([
        { text: 'Ver el aviso en example.com', url: good },
      ]);
      expect(text).toMatch(/todavía<\/i>\n\n🔗 [^\n]*$/);
      expect(text).toContain(`🔗 <a href="${url}">Ver en `);
      expect(textWithLinks).toBe(
        `${text}\n🔗 <a href="${good}">Ver en example.com</a>`,
      );
    },
  );

  it('keeps each text in one line', () => {
    expect(alone({ title: ' JEFE\n DE   QA ' })).toContain('<b>JEFE DE QA</b>');
  });

  it.each(['a', '&', '"', '😀'])(
    'cuts a title of 5000 "%s" without breaking it',
    (character) => {
      const title = character.repeat(5000);
      const { text, textWithLinks } = messageOf({ title });
      const list = summary([opening({ title })]);
      for (const one of [text, textWithLinks, list]) {
        expectToFit(one);
        expect(one).toContain('…<');
      }
      for (const one of [textWithLinks, list]) {
        expect(one).toContain('https://www.trabajito.com.bo/trabajo/1');
      }
    },
  );

  it('writes a summary by groups, the urgent ones first', () => {
    const soon = { on: '26/12', daysLeft: 0 };
    const url = (id: number) => `https://example.com/${id}`;
    expect(
      toTelegramMessage({
        kind: 'summary',
        openings: [
          opening({
            title: 'Data Engineer',
            topic: 'data',
            city: '',
            posted: null,
            url: url(1),
          }),
          opening({ closes: { on: '22/01', daysLeft: 27 }, url: url(2) }),
          opening({
            title: 'Desarrollador Backend',
            posted: OLD,
            url: url(3),
          }),
          opening({ title: 'Tester', topic: 'qa', url: url(4) }),
          opening({
            title: 'Desarrollador(a) Full Stack Semi Senior',
            company: 'Conecta Redes',
            closes: soon,
            url: url(5),
          }),
        ],
      }),
    ).toMatchObject({
      text: [
        '📡 <b>5 vacantes para vos</b>',
        '',
        '⏰ <b>CIERRAN PRONTO</b>',
        '<blockquote><a href="https://example.com/5">Desarrollador(a) Full Stack Semi Senior</a>',
        'Conecta Redes · Santa Cruz',
        '🆕 Publicada hace 4 días',
        '⏳ Cierra <b>HOY</b></blockquote>',
        '',
        '💻 <b>DESARROLLO</b>',
        '<blockquote><a href="https://example.com/2">Programador Full Stack</a>',
        'BATEBOL S.A. · Santa Cruz',
        '🆕 Publicada hace 4 días',
        '⏳ Cierra el 22/01',
        '',
        '<a href="https://example.com/3">Desarrollador Backend</a>',
        'BATEBOL S.A. · Santa Cruz',
        '🗓 Publicada hace 1 mes</blockquote>',
        '',
        '🧪 <b>QA</b>',
        '<blockquote><a href="https://example.com/4">Tester</a>',
        'BATEBOL S.A. · Santa Cruz',
        '🆕 Publicada hace 4 días</blockquote>',
        '',
        '📊 <b>DATOS E IA</b>',
        '<blockquote><a href="https://example.com/1">Data Engineer</a>',
        'BATEBOL S.A.</blockquote>',
        '',
        '<i>Tocá un título para abrir el aviso.</i>',
      ].join('\n'),
      buttons: [],
    });
  });

  it('writes a summary of one opening in singular, without empty groups', () => {
    expect(summary([opening({ company: '', city: '' })])).toBe(
      [
        '📡 <b>1 vacante para vos</b>',
        '',
        '💻 <b>DESARROLLO</b>',
        '<blockquote><a href="https://www.trabajito.com.bo/trabajo/1">Programador Full Stack</a>',
        '🆕 Publicada hace 4 días</blockquote>',
        '',
        '<i>Tocá un título para abrir el aviso.</i>',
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
    expectToFit(text);
    expect(text).toMatch(/^📡 <b>104 vacantes para vos/);
    expect(text.match(/>Urgente</g)).toHaveLength(10);
    const items = itemsOf(text);
    expect(items.length).toBeGreaterThan(15);
    // No group is left with only its name.
    expect(text).not.toContain('DATOS E IA');
    expect(text).toMatch(
      new RegExp(
        `BATEBOL S\\.A\\. · Santa Cruz\n🆕 Publicada hace 4 días</blockquote>\n\n… y ${104 - items.length} más que no entran en este mensaje\n\n<i>Tocá [^\n]*</i>$`,
      ),
    );
  });

  it('has at most 100 entities, as Telegram ignores the links after them', () => {
    const openings = Array.from({ length: 60 }, () =>
      opening({
        title: 'A',
        company: '',
        city: '',
        url: 'https://a.bo/1',
        twins: [{ id: 2, url: 'https://b.bo/1' }],
        closes: { on: '28/12', daysLeft: 1 },
        match: matchOf(),
      }),
    );
    const text = summary(openings);
    expectToFit(text);
    // Four of the message and its group, and four of each opening.
    expect(entitiesIn(text)).toBe(100);
    expect(itemsOf(text)).toHaveLength(24);
    // It was not cut by its length.
    expect(text.length).toBeLessThan(MAX - 500);
    expect(text).toContain(
      '</blockquote>\n\n… y 36 más que no entran en este mensaje\n\n<i>',
    );
  });

  it('tells without its links an opening whose addresses are too long', () => {
    const url = `https://example.com/${'a'.repeat(MAX)}`;
    const long = opening({ id: 7, url, twins: [{ id: 8, url }] });
    const { text, leftOut } = toTelegramMessage({
      kind: 'summary',
      openings: [long, opening({ title: 'Analista BI' })],
    });
    expectToFit(text);
    expect(text).toContain('<blockquote>Programador Full Stack\nBATEBOL');
    expect(text).toContain('>Analista BI</a>');
    expect(text).not.toContain('aaaa');
    // Otherwise no message would ever have it.
    expect(leftOut).toEqual([]);
  });

  describe('which openings it left out', () => {
    const jobs = (count: number, changes: Partial<AlertedOpening> = {}) =>
      Array.from({ length: count }, (_, index) =>
        opening({
          id: index + 1,
          url: `https://example.com/trabajo/${index + 100}`,
          match: matchOf(),
          ...changes,
        }),
      );
    const idsIn = (text: string) =>
      [...text.matchAll(/trabajo\/(\d+)"/g)].map(([, id]) => Number(id) - 99);
    const leftOutOf = (openings: AlertedOpening[]) =>
      toTelegramMessage({ kind: 'summary', openings }).leftOut;
    /** By trying, so the test does not depend on the texts. */
    const room = (() => {
      let count = 1;
      while (leftOutOf(jobs(count + 1)).length === 0) count++;
      return count;
    })();

    it('says none when all fit, and the last one when there is one more', () => {
      expect(room).toBeGreaterThan(15);
      expect(leftOutOf(jobs(1))).toEqual([]);
      expect(leftOutOf(jobs(room))).toEqual([]);
      expect(leftOutOf(jobs(room + 1))).toEqual([room + 1]);
    });

    it('says the same that the text does not have, in the order of the text', () => {
      const openings = jobs(200).map((one) => ({
        ...one,
        // The last ones are the best.
        match: matchOf({ score: one.id > 190 ? 99 : 80 }),
      }));
      const told: number[] = [];
      let rest = openings;
      for (let message = 0; message < 3; message++) {
        const { text, leftOut } = toTelegramMessage({
          kind: 'summary',
          openings: rest,
        });
        expectToFit(text);
        expect(text).toContain(`${rest.length} vacantes para vos`);
        expect(text).toContain(`… y ${leftOut.length} más que no entran`);
        expect(idsIn(text)).toHaveLength(rest.length - leftOut.length);
        told.push(...idsIn(text));
        rest = rest.filter(({ id }) => leftOut.includes(id));
      }
      expect(told.slice(0, 10)).toEqual([
        191, 192, 193, 194, 195, 196, 197, 198, 199, 200,
      ]);
      const all = [...told, ...rest.map(({ id }) => id)];
      expect(new Set(all).size).toBe(200);
      expect(all).toHaveLength(200);
    });

    it('says none in the other messages', () => {
      expect(messageOf().leftOut).toEqual([]);
    });
  });

  describe('with a score', () => {
    const scored = (changes?: Partial<AlertedMatch>) =>
      alone({ match: matchOf(changes) });

    it('writes how the opening fits him', () => {
      expect(
        messageOf({
          title: 'Ingeniero de Software',
          company: 'Glow',
          posted: OLD,
          closes: { on: '02/01', daysLeft: 7 },
          match: matchOf({ warnings: ['Pide viajar'] }),
        }),
      ).toMatchObject({
        text: [
          '🟢 <b>95 · APLICÁ YA</b>',
          '',
          '<b>Ingeniero de Software</b>',
          '🏢 Glow',
          '📍 Santa Cruz',
          '⏳ Cierra <b>el 02/01</b>, en 7 días',
          '🗓 Publicada <b>hace 1 mes</b>, el 24/11',
          '',
          '✅ <b>Cumplís</b>',
          '<blockquote>• TypeScript',
          '• React y Next.js',
          '• PostgreSQL',
          '• APIs REST</blockquote>',
          '',
          '🧩 <b>Te falta</b>',
          '<blockquote>• Supabase <i>(deseable)</i></blockquote>',
          '',
          '👀 <b>Tené en cuenta</b>',
          '<blockquote>• Pide viajar</blockquote>',
          '',
          '💬 <i>Tenés experiencia sólida en TypeScript, React y PostgreSQL.</i>',
        ].join('\n'),
        buttons: [{ text: 'Ver el aviso en trabajito.com.bo' }],
      });
    });

    it('writes the brakes together, each in its line', () => {
      const text = scored({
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
      });
      expect(text).toMatch(/^🟡 <b>60 · PODÉS INTENTAR<\/b>\n\n<b>Programador/);
      expect(text).toContain(
        [
          '🧩 <b>Te falta</b>',
          '<blockquote>• Kafka',
          '• Redis <i>(deseable)</i></blockquote>',
          '',
          '✋ Piden 5 años y tenés 3',
          '✋ El aviso no nombra ninguna tecnología',
          '',
          '👀 <b>Tené en cuenta</b>',
          '<blockquote>• Hay turnos',
          '• Pide viajar</blockquote>',
          '',
          '💬 <i>Tenés',
        ].join('\n'),
      );
    });

    it('leaves out what it does not know', () => {
      const text = scored({ met: [], missing: [], reason: ' ' });
      expect(text).toMatch(
        /📍 Santa Cruz\n🆕 Publicada <b>hace 4 días<\/b>, el 22\/12$/,
      );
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
        />• Licenciatura en Ingeniería de Sistemas[^\n]{0,25}… <i>\(deseable\)<\/i><\/blockquote>\n/,
      );
    });

    it.each(['a', '&', '😀'])(
      'fits in a message with every text as long as possible: "%s"',
      (character) => {
        const long = character.repeat(5000);
        const url = `https://example.com/${'a'.repeat(300)}`;
        const { text, textWithLinks } = messageOf({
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
        expectToFit(text);
        expectToFit(textWithLinks);
        expect(textWithLinks.split(`href="${url}"`)).toHaveLength(3);
      },
    );

    it('leaves out only the links that do not fit in the text', () => {
      const long = `https://example.com/${'a'.repeat(MAX)}`;
      const { buttons, textWithLinks } = messageOf({
        twins: [
          { id: 2, url: long },
          { id: 3, url: 'https://example.com/3' },
        ],
      });
      expect(buttons).toHaveLength(3);
      expectToFit(textWithLinks);
      expect(textWithLinks.match(/🔗/g)).toHaveLength(2);
      expect(textWithLinks).toContain('href="https://example.com/3"');
    });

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
          scoredOpening(2, 60, 'try', {
            match: matchOf({
              score: 60,
              level: 'try',
              brakes: ['Piden 5 años y tenés 3', 'Es <una> pasantía'],
            }),
            closes: { on: '22/01', daysLeft: 27 },
            twins: [{ id: 9, url: 'https://www.trabajito.com.bo/9' }],
          }),
          scoredOpening(3, 80, 'apply'),
          scoredOpening(4, 95, 'apply', { topic: 'data' }),
          scoredOpening(5, 55, 'try', { closes: { on: '26/12', daysLeft: 0 } }),
        ]),
      ).toBe(
        [
          '📡 <b>5 vacantes para vos</b>',
          '',
          '⏰ <b>CIERRAN PRONTO</b>',
          '<blockquote><b>55</b> · <a href="https://example.com/5">Vacante 5</a>',
          'BATEBOL S.A. · Santa Cruz',
          '🆕 Publicada hace 4 días',
          '⏳ Cierra <b>HOY</b></blockquote>',
          '',
          '🟢 <b>APLICÁ YA</b>',
          '<blockquote><b>95</b> · <a href="https://example.com/4">Vacante 4</a>',
          'BATEBOL S.A. · Santa Cruz',
          '🆕 Publicada hace 4 días',
          '',
          '<b>80</b> · <a href="https://example.com/3">Vacante 3</a>',
          'BATEBOL S.A. · Santa Cruz',
          '🆕 Publicada hace 4 días</blockquote>',
          '',
          '🟡 <b>PODÉS INTENTAR</b>',
          '<blockquote><b>60</b> · <a href="https://example.com/2">Vacante 2</a>',
          'BATEBOL S.A. · Santa Cruz',
          '🆕 Publicada hace 4 días',
          '⏳ Cierra el 22/01',
          '✋ Piden 5 años y tenés 3 · Es &lt;una&gt; pasantía',
          '🔗 También en <a href="https://www.trabajito.com.bo/9">trabajito.com.bo</a></blockquote>',
          '',
          '🤖 <b>SIN PUNTAJE TODAVÍA</b>',
          '<blockquote><a href="https://example.com/1">Vacante 1</a>',
          'BATEBOL S.A. · Santa Cruz',
          '🆕 Publicada hace 4 días</blockquote>',
          '',
          '<i>Tocá un título para abrir el aviso.</i>',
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
      const items = itemsOf(text);
      expectToFit(text);
      expect(items.length).toBeGreaterThan(15);
      expect(items.every((item) => item.includes('<b>90</b> · '))).toBe(true);
      expect(text).toContain(`… y ${80 - items.length} más que no entran`);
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

    it('has one button for each site', () => {
      const { text, buttons, textWithLinks } = messageOf(analyst);
      expect(text).not.toContain('https://');
      expect(buttons).toEqual([
        {
          text: 'Ver el aviso en nexocorp.evaluar.com',
          url: 'https://nexocorp.evaluar.com/trabajo/senior-data-analyst/',
        },
        {
          text: 'Ver el aviso en trabajito.com.bo',
          url: 'https://www.trabajito.com.bo/trabajo/K62Y',
        },
      ]);
      expect(textWithLinks).toBe(
        [
          text,
          '',
          '🔗 <a href="https://nexocorp.evaluar.com/trabajo/senior-data-analyst/">Ver en nexocorp.evaluar.com</a>',
          '🔗 <a href="https://www.trabajito.com.bo/trabajo/K62Y">Ver en trabajito.com.bo</a>',
        ].join('\n'),
      );
    });

    it('is one opening of a summary, with the other link too', () => {
      expect(summary([analyst])).toBe(
        [
          '📡 <b>1 vacante para vos</b>',
          '',
          '📊 <b>DATOS E IA</b>',
          '<blockquote><a href="https://nexocorp.evaluar.com/trabajo/senior-data-analyst/">Senior Data Analyst</a>',
          'NEXOCORP · Santa Cruz de la Sierra',
          '🆕 Publicada hace 4 días',
          '⏳ Cierra el 16/01/2027',
          '🔗 También en <a href="https://www.trabajito.com.bo/trabajo/K62Y">trabajito.com.bo</a></blockquote>',
          '',
          '<i>Tocá un título para abrir el aviso.</i>',
        ].join('\n'),
      );
    });

    it('escapes both links', () => {
      const url = 'https://example.com/?a=1&b="><i>';
      const risky = { url, twins: [{ id: 2, url }] };
      const escaped =
        'href="https://example.com/?a=1&amp;b=&quot;&gt;&lt;i&gt;"';
      for (const text of [
        messageOf(risky).textWithLinks,
        summary([opening(risky)]),
      ]) {
        expect(text.split(escaped)).toHaveLength(3);
      }
    });

    it('fits in a message, and never cuts an opening in two', () => {
      const text = summary(Array.from({ length: 60 }, () => analyst));
      expectToFit(text);
      const items = itemsOf(text);
      expect(
        text.match(/🔗 También en .*trabajito\.com\.bo<\/a>/g),
      ).toHaveLength(items.length);
      expect(text).toContain(`… y ${60 - items.length} más que no entran`);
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
      toTelegramMessage({ kind: 'source-down', sources }).text;
    const recoveredText = (...sources: RecoveredSource[]) =>
      toTelegramMessage({ kind: 'source-recovered', sources }).text;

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
          '🔌 <b>2 fuentes de vacantes tienen problemas</b>',
          '',
          '<blockquote><b>banco.example.com</b>',
          'Falla al revisarla, desde el 10/03/2026 07:00',
          '',
          '<b>otra.example.com</b>',
          'De pronto no muestra ninguna vacante, desde el 09/03/2026 19:00</blockquote>',
          '',
          '<i>Mientras tanto pueden faltarte sus vacantes nuevas. Habrá otro aviso cuando se solucione.</i>',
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
          '<blockquote><b>banco.example.com</b>',
          'Volvió a funcionar',
          '',
          '<b>otra.example.com</b>',
          'Responde sin ninguna vacante, y ya se toma como cierto. Las que tenía guardadas quedan cerradas</blockquote>',
        ].join('\n'),
      );
    });

    it('writes one source in singular', () => {
      expect(downText(down())).toMatch(
        /^🔌 <b>Una fuente de vacantes tiene problemas<\/b>\n/,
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
        expect(text).toContain('<b>A &amp; B &lt;i&gt;</b>\n');
      }
    });

    it('fits in a message, and keeps its last line', () => {
      const text = downText(...Array.from({ length: 200 }, () => down()));
      expectToFit(text);
      expect(text).toMatch(
        /<\/blockquote>\n\n… y \d+ más que no entran en este mensaje\n/,
      );
      expect(text).toMatch(/cuando se solucione\.<\/i>$/);
    });
  });
});
