import { describe, expect, it, type Mock, vi } from 'vitest';
import type { Alert } from '../../domain/alert.js';
import type { OpeningAlert } from '../../domain/opening-alerts.js';
import { toTelegramMessage } from './telegram-message.js';
import { TelegramNotifier } from './telegram-notifier.js';

const TOKEN = '123456:invented-token';
const ADDRESS = `https://api.telegram.org/bot${TOKEN}/sendMessage`;

const ALERT: OpeningAlert = {
  kind: 'opening',
  openings: [
    {
      id: 1,
      title: 'DESARROLLADOR <SENIOR>',
      company: 'BANCO INVENTADO',
      city: 'COCHABAMBA',
      posted: null,
      closes: null,
      topic: 'development',
      url: 'https://example.com/1',
      twins: [],
      match: null,
    },
  ],
};

/** Sends one alert to a Telegram that does what the test wants. */
function send(
  telegram: typeof fetch,
  timeoutMs?: number,
  alert: Alert = ALERT,
) {
  const settings = { token: TOKEN, chatId: '-1001' };
  return new TelegramNotifier(settings, { fetch: telegram, timeoutMs }).send(
    alert,
  );
}

const refusal = (status: number, description: string, parameters?: object) =>
  Response.json(
    { ok: false, error_code: status, description, parameters },
    { status },
  );

/** The same answer to every request. Only the buttons deserve a second one. */
async function refuse(
  status: number,
  text: string,
  parameters?: object,
  requests = 1,
) {
  const telegram = vi.fn<typeof fetch>(async () =>
    refusal(status, text, parameters),
  );
  const delivery = await send(telegram);
  expect(telegram).toHaveBeenCalledTimes(requests);
  return delivery;
}

const bodies = (telegram: Mock<typeof fetch>) =>
  telegram.mock.calls.map(
    ([, request]) => JSON.parse(request?.body as string) as unknown,
  );

describe('TelegramNotifier', () => {
  it('sends the message as HTML with its button, without a link preview', async () => {
    const telegram = vi.fn<typeof fetch>(async () =>
      Response.json({ ok: true, result: { message_id: 1 } }),
    );
    expect(await send(telegram)).toEqual({ status: 'accepted' });

    expect(telegram).toHaveBeenCalledTimes(1);
    const [address, request] = telegram.mock.calls[0] ?? [];
    expect(address).toBe(ADDRESS);
    expect(request).toMatchObject({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: expect.any(AbortSignal),
    });
    expect(bodies(telegram)).toEqual([
      {
        chat_id: '-1001',
        text: toTelegramMessage(ALERT).text,
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: 'Ver el aviso en example.com',
                url: 'https://example.com/1',
              },
            ],
          ],
        },
      },
    ]);
  });

  it('has one row of buttons for each site', async () => {
    const telegram = vi.fn<typeof fetch>(async () =>
      Response.json({ ok: true }),
    );
    const [opening] = ALERT.openings;
    const url = 'https://www.trabajito.com.bo/2';
    await send(telegram, undefined, {
      kind: 'opening',
      openings: [{ ...opening, twins: [{ id: 2, url }] }],
    });
    expect(bodies(telegram)).toMatchObject([
      {
        reply_markup: {
          inline_keyboard: [
            [{ url: 'https://example.com/1' }],
            [{ text: 'Ver el aviso en trabajito.com.bo', url }],
          ],
        },
      },
    ]);
  });

  it('sends no keyboard without buttons, nor twice if it is refused', async () => {
    const text = 'Bad Request: BUTTON_URL_INVALID';
    const telegram = vi.fn<typeof fetch>(async () => refusal(400, text));
    const delivery = await send(telegram, undefined, {
      kind: 'summary',
      openings: ALERT.openings,
    });
    expect(delivery).toEqual({
      status: 'failed',
      reason: `Telegram answered HTTP 400: ${text}`,
    });
    expect(telegram).toHaveBeenCalledTimes(1);
    expect(bodies(telegram)[0]).not.toHaveProperty('reply_markup');
  });

  it('says which openings of a summary were not in the message', async () => {
    const [opening] = ALERT.openings;
    const openings = Array.from({ length: 200 }, (_, id) => ({
      ...opening,
      id,
    }));
    const { leftOut } = toTelegramMessage({ kind: 'summary', openings });
    expect(leftOut.length).toBeGreaterThan(100);
    const deliver = (answer: () => Response) =>
      send(async () => answer(), undefined, { kind: 'summary', openings });
    expect(await deliver(() => Response.json({ ok: true }))).toEqual({
      status: 'accepted',
      leftOut,
    });
    expect(
      await deliver(() => refusal(400, "Bad Request: can't parse entities")),
    ).toMatchObject({ status: 'rejected', leftOut });
    expect(await deliver(() => refusal(500, 'Oops'))).not.toHaveProperty(
      'leftOut',
    );
  });

  describe('when Telegram refuses the buttons', () => {
    const BUTTON = 'Bad Request: BUTTON_URL_INVALID';

    it.each([
      BUTTON,
      "Bad Request: inline keyboard button URL 'https://x' is invalid: Wrong HTTP URL",
      'Bad Request: wrong HTTP URL specified',
      "Bad Request: can't parse inline keyboard button",
      'Bad Request: SOMETHING_NEW_INVALID',
      'Bad Request: object expected as reply markup',
      'Bad Request: REPLY_MARKUP_INVALID',
    ])('sends it at once with the links in the text: %s', async (text) => {
      const telegram = vi
        .fn<typeof fetch>(async () => Response.json({ ok: true }))
        .mockResolvedValueOnce(refusal(400, text));
      expect(await send(telegram)).toEqual({ status: 'accepted' });

      expect(telegram).toHaveBeenCalledTimes(2);
      expect(telegram.mock.calls[1]?.[0]).toBe(ADDRESS);
      const { textWithLinks } = toTelegramMessage(ALERT);
      expect(textWithLinks).toContain('href="https://example.com/1"');
      expect(bodies(telegram)[1]).toEqual({
        chat_id: '-1001',
        text: textWithLinks,
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
      });
    });

    it('counts only the second answer, and there is no third one', async () => {
      for (const [answer, delivery] of [
        [
          refusal(400, 'Bad Request: message is too long'),
          {
            status: 'rejected',
            reason:
              'Telegram answered HTTP 400: Bad Request: message is too long',
          },
        ],
        [
          refusal(429, 'Too Many Requests', { retry_after: 35 }),
          {
            status: 'failed',
            reason: 'Telegram answered HTTP 429: too many messages',
            retryAfterMs: 35_000,
          },
        ],
        [
          refusal(400, BUTTON),
          { status: 'failed', reason: `Telegram answered HTTP 400: ${BUTTON}` },
        ],
      ] as const) {
        const telegram = vi
          .fn<typeof fetch>()
          .mockResolvedValueOnce(refusal(400, BUTTON))
          .mockResolvedValueOnce(answer);
        expect(await send(telegram)).toEqual(delivery);
        expect(telegram).toHaveBeenCalledTimes(2);
      }
    });

    it('never tells the token of the second request', async () => {
      const telegram = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(refusal(400, `${BUTTON} ${ADDRESS}`))
        .mockRejectedValueOnce(new Error(`Failed to parse ${ADDRESS}`));
      expect(await send(telegram)).toStrictEqual({
        status: 'failed',
        reason: 'Telegram could not be reached',
      });

      telegram
        .mockResolvedValueOnce(refusal(400, BUTTON))
        .mockResolvedValueOnce(refusal(500, `Bad: ${ADDRESS}`));
      expect(await send(telegram)).toStrictEqual({
        status: 'failed',
        reason:
          'Telegram answered HTTP 500: Bad: https://api.telegram.org/bot***/sendMessage',
      });
    });
  });

  it.each([
    'Bad Request: can\'t parse entities: Unsupported start tag "chat"',
    // Not about a button, so it is not sent twice.
    'Bad Request: can\'t parse entities: Unsupported start tag "button"',
    'Bad Request: message is too long',
    'Bad Request: message text is empty',
  ])('is rejected by its content: %s', async (description) => {
    expect(await refuse(400, description)).toEqual({
      status: 'rejected',
      reason: `Telegram answered HTTP 400: ${description}`,
    });
  });

  it.each([
    [401, 'Unauthorized', 'TELEGRAM_BOT_TOKEN'],
    [404, 'Not Found', 'TELEGRAM_BOT_TOKEN'],
    [400, 'Bad Request: chat not found', 'TELEGRAM_CHAT_ID'],
    [400, 'Bad Request: PEER_ID_INVALID', 'TELEGRAM_CHAT_ID'],
    [400, 'Bad Request: have no rights to send a message', 'TELEGRAM_CHAT_ID'],
    [
      400,
      'Bad Request: group chat was upgraded to a supergroup chat',
      'TELEGRAM_CHAT_ID',
    ],
    [403, 'Forbidden: bot was blocked by the user', 'TELEGRAM_CHAT_ID'],
  ])('HTTP %i "%s" fails because of %s', async (status, text, setting) => {
    expect(await refuse(status, text)).toEqual({
      status: 'failed',
      reason: `Telegram answered HTTP ${status}: ${text}. Check ${setting}`,
    });
  });

  it('fails when it does not know the problem, so nothing is lost', async () => {
    const text = 'Bad Request: CHANNEL_PRIVATE';
    // It may be a button, so it is sent again without them.
    expect(await refuse(400, text, undefined, 2)).toEqual({
      status: 'failed',
      reason: `Telegram answered HTTP 400: ${text}`,
    });
  });

  it('fails with the wait that Telegram asks for', async () => {
    const text = 'Too Many Requests: retry after 35';
    expect(await refuse(429, text, { retry_after: 35 })).toEqual({
      status: 'failed',
      reason: 'Telegram answered HTTP 429: too many messages',
      retryAfterMs: 35_000,
    });
  });

  it.each([
    ['HTTP 502', new Response('<html>Bad Gateway</html>', { status: 502 })],
    // Not from Telegram, so it says nothing about the message.
    ['HTTP 400', new Response('<html>Proxy</html>', { status: 400 })],
    ['HTTP 200', new Response('<html>Hotel wifi</html>')],
    ['HTTP 200', Response.json({ ok: false })],
  ])('fails when the answer is an unexpected %s', async (status, response) => {
    expect(await send(async () => response)).toEqual({
      status: 'failed',
      reason: `Telegram answered ${status}`,
    });
  });

  it('waits longer when there is no answer, as it may have arrived', async () => {
    const silent: typeof fetch = (_, request) =>
      new Promise((_resolve, reject) => {
        const signal = request?.signal;
        signal?.addEventListener('abort', () => reject(signal.reason as Error));
      });
    // The timer of a timeout does not keep Node running by itself.
    const alive = setTimeout(() => undefined, 5_000);
    expect(await send(silent, 10)).toEqual({
      status: 'failed',
      reason: 'Telegram did not answer in time',
      retryAfterMs: 300_000,
    });
    clearTimeout(alive);
  });

  it.each([
    [200, { status: 'accepted' }],
    [502, { status: 'failed', reason: 'Telegram could not be reached' }],
  ])('trusts HTTP %i when the answer is cut', async (status, delivery) => {
    const body = new ReadableStream({
      start: (controller) => controller.error(new Error(`cut ${ADDRESS}`)),
    });
    expect(await send(async () => new Response(body, { status }))).toEqual(
      delivery,
    );
  });

  describe('never tells the token', () => {
    it.each([
      [
        'Telegram could not be reached',
        new Error(`Failed to parse ${ADDRESS}`),
      ],
      ['Telegram could not be reached', `failed: ${ADDRESS}`],
      [
        'Telegram could not be reached (ENOTFOUND)',
        new TypeError(`fetch failed: ${ADDRESS}`, {
          cause: Object.assign(new Error(ADDRESS), { code: 'ENOTFOUND' }),
        }),
      ],
      [
        'Telegram could not be reached',
        new TypeError('fetch failed', { cause: { code: ADDRESS } }),
      ],
    ])('says only "%s"', async (reason, error) => {
      const delivery = await send(async () => {
        throw error;
      });
      // Strict: nothing else, such as the original error.
      expect(delivery).toStrictEqual({ status: 'failed', reason });
    });

    it.each([400, 401, 500])('nor when HTTP %i repeats it', async (status) => {
      const requests = status === 400 ? 2 : 1;
      const text = `Bad: ${ADDRESS}\n`;
      const delivery = await refuse(status, text, undefined, requests);
      expect(JSON.stringify(delivery)).toContain('/bot***/sendMessage');
      expect(JSON.stringify(delivery)).not.toContain('invented-token');
    });
  });
});
