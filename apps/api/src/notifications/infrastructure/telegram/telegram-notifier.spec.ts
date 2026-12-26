import { describe, expect, it, vi } from 'vitest';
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
      postedOn: '12/05/2026',
      closes: null,
      topic: 'development',
      url: 'https://example.com/1',
      twins: [],
      match: null,
    },
  ],
};

/** Sends one alert to a Telegram that does what the test wants. */
function send(telegram: typeof fetch, timeoutMs?: number) {
  const settings = { token: TOKEN, chatId: '-1001' };
  return new TelegramNotifier(settings, { fetch: telegram, timeoutMs }).send(
    ALERT,
  );
}

function refuse(status: number, description: string, parameters?: object) {
  return send(async () =>
    Response.json(
      { ok: false, error_code: status, description, parameters },
      { status },
    ),
  );
}

describe('TelegramNotifier', () => {
  it('sends the message as HTML, without a link preview', async () => {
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
    expect(JSON.parse(request?.body as string)).toEqual({
      chat_id: '-1001',
      text: toTelegramMessage(ALERT),
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
    });
  });

  it.each([
    'Bad Request: can\'t parse entities: Unsupported start tag "chat"',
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
    expect(await refuse(400, text)).toEqual({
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
      const delivery = await refuse(status, `Bad: ${ADDRESS}\n`);
      expect(JSON.stringify(delivery)).toContain('/bot***/sendMessage');
      expect(JSON.stringify(delivery)).not.toContain('invented-token');
    });
  });
});
