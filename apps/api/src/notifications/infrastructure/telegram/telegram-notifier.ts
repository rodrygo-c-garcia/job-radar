import { z } from 'zod';
import type { Delivery, Notifier } from '../../application/notifier.js';
import type { OpeningAlert } from '../../domain/opening-alerts.js';
import { toTelegramMessage } from './telegram-message.js';

const TIMEOUT_MS = 10_000;

export interface TelegramSettings {
  token: string;
  chatId: string;
}

export interface TelegramNotifierOptions {
  fetch?: typeof fetch;
  timeoutMs?: number;
}

const answerSchema = z.object({
  ok: z.boolean(),
  description: z.string().optional(),
  parameters: z.object({ retry_after: z.number().optional() }).optional(),
});

type Answer = z.infer<typeof answerSchema>;

/**
 * Sends the alerts to one chat through a Telegram bot. The address of a request
 * has the token, and an error of `fetch` can have the address, so no original
 * error goes out of here.
 */
export class TelegramNotifier implements Notifier {
  private readonly fetch: typeof fetch;
  private readonly timeoutMs: number;

  constructor(
    private readonly settings: TelegramSettings,
    options: TelegramNotifierOptions = {},
  ) {
    this.fetch = options.fetch ?? fetch;
    this.timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
  }

  async send(alert: OpeningAlert): Promise<Delivery> {
    const { token, chatId } = this.settings;
    const body = JSON.stringify({
      chat_id: chatId,
      text: toTelegramMessage(alert),
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
    });
    let status: number;
    let answer: string;
    try {
      const response = await this.fetch(
        `https://api.telegram.org/bot${token}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
          signal: AbortSignal.timeout(this.timeoutMs),
        },
      );
      status = response.status;
      // The timeout also covers the body.
      answer = await response.text();
    } catch (error) {
      return { status: 'failed', reason: networkReason(error) };
    }
    return this.toDelivery(status, parseAnswer(answer));
  }

  private toDelivery(status: number, answer: Answer | null): Delivery {
    if (status === 200 && answer?.ok) return { status: 'accepted' };
    if (status === 429) {
      const seconds = answer?.parameters?.retry_after;
      return {
        status: 'failed',
        // Not the description: it has the seconds, so each one is different.
        reason: 'Telegram answered HTTP 429: too many messages',
        ...(seconds && { retryAfterMs: seconds * 1000 }),
      };
    }

    const description = answer?.description
      ?.replaceAll(this.settings.token, '***')
      .trim();
    const reason = `Telegram answered HTTP ${status}${description ? `: ${description}` : ''}`;
    if (status === 401 || status === 404) {
      return failed(`${reason}. Check TELEGRAM_BOT_TOKEN`);
    }
    if (status === 403) return failed(`${reason}. Check TELEGRAM_CHAT_ID`);
    // Without a description the answer does not come from Telegram.
    if (status !== 400 || !description) return failed(reason);
    return isAboutChat(description)
      ? failed(`${reason}. Check TELEGRAM_CHAT_ID`)
      : { status: 'rejected', reason };
  }
}

function failed(reason: string): Delivery {
  return { status: 'failed', reason };
}

/**
 * Telegram answers 400 both to a wrong chat and to a wrong text, and only the
 * description tells them apart. An error in the markup may quote the text.
 */
function isAboutChat(description: string): boolean {
  return (
    !/parse entities/i.test(description) &&
    /chat|peer|rights|topic/i.test(description)
  );
}

function parseAnswer(text: string): Answer | null {
  try {
    return answerSchema.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}

/** Only the kind of error: its message may have the address, with the token. */
function networkReason(error: unknown): string {
  if (error instanceof Error && error.name === 'TimeoutError') {
    return 'Telegram did not answer in time';
  }
  const code = codeOf(error);
  return `Telegram could not be reached${code ? ` (${code})` : ''}`;
}

/** Such as ENOTFOUND, from the network error that `fetch` keeps as cause. */
function codeOf(error: unknown): string | null {
  const parsed = z
    .object({ cause: z.object({ code: z.string().regex(/^[A-Z][A-Z\d_]*$/) }) })
    .safeParse(error);
  return parsed.data?.cause.code ?? null;
}
