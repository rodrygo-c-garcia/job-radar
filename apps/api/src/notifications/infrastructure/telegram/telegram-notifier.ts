import { z } from 'zod';
import type {
  Delivery,
  Notifier,
} from '../../application/ports/notifier.port.js';
import type { Alert } from '../../domain/alert.js';
import {
  type TelegramButton,
  type TelegramMessage,
  toTelegramMessage,
} from './telegram-message.js';

const TIMEOUT_MS = 10_000;
/** After a timeout the message may have arrived, so it is not repeated soon. */
const UNSURE_WAIT_MS = 5 * 60_000;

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

interface Attempt {
  delivery: Delivery;
  /** The text may be right, so it can go out without them. */
  areButtonsRefused: boolean;
}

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

  async send(alert: Alert): Promise<Delivery> {
    const message = toTelegramMessage(alert);
    const delivery = await this.deliver(message);
    const { leftOut } = message;
    return delivery.status === 'failed' || leftOut.length === 0
      ? delivery
      : { ...delivery, leftOut };
  }

  private async deliver({
    text,
    buttons,
    textWithLinks,
  }: TelegramMessage): Promise<Delivery> {
    const first = await this.attempt(text, buttons);
    if (buttons.length === 0 || !first.areButtonsRefused) return first.delivery;
    const second = await this.attempt(textWithLinks, []);
    return second.delivery;
  }

  private async attempt(
    text: string,
    buttons: readonly TelegramButton[],
  ): Promise<Attempt> {
    const { token, chatId } = this.settings;
    const body = JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      ...(buttons.length > 0 && {
        reply_markup: { inline_keyboard: buttons.map((button) => [button]) },
      }),
    });
    let status: number | undefined;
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
      // Telegram said yes, and only the rest of its answer was lost.
      const delivery: Delivery =
        status === 200 ? { status: 'accepted' } : networkFailure(error);
      return { delivery, areButtonsRefused: false };
    }
    const parsed = parseAnswer(answer);
    return {
      delivery: this.toDelivery(status, parsed),
      areButtonsRefused:
        status === 400 && isAboutButtons(parsed?.description ?? ''),
    };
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
    if (isAboutContent(description)) return { status: 'rejected', reason };
    return failed(
      isAboutChat(description) ? `${reason}. Check TELEGRAM_CHAT_ID` : reason,
    );
  }
}

function failed(reason: string): Delivery {
  return { status: 'failed', reason };
}

/**
 * Telegram answers 400 both to a wrong chat and to a wrong text, and only the
 * description tells them apart. A rejected message is never sent again, so an
 * unknown problem is not one of these.
 */
function isAboutContent(description: string): boolean {
  return /parse entities|message is too long|text is empty/i.test(description);
}

/**
 * Such as BUTTON_URL_INVALID. Any problem that is not of the text or of the chat
 * counts, also an unknown one, so an alert never waits for ever for its button.
 */
function isAboutButtons(description: string): boolean {
  return (
    description !== '' &&
    !isAboutContent(description) &&
    !isAboutChat(description)
  );
}

function isAboutChat(description: string): boolean {
  return /chat|peer|rights|topic/i.test(description);
}

function parseAnswer(text: string): Answer | null {
  try {
    return answerSchema.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}

/** Only the kind of error: its message may have the address, with the token. */
function networkFailure(error: unknown): Delivery {
  if (error instanceof Error && error.name === 'TimeoutError') {
    return {
      status: 'failed',
      reason: 'Telegram did not answer in time',
      retryAfterMs: UNSURE_WAIT_MS,
    };
  }
  const code = codeOf(error);
  return failed(`Telegram could not be reached${code ? ` (${code})` : ''}`);
}

/** Such as ENOTFOUND, from the network error that `fetch` keeps as cause. */
function codeOf(error: unknown): string | null {
  const parsed = z
    .object({ cause: z.object({ code: z.string().regex(/^[A-Z][A-Z\d_]*$/) }) })
    .safeParse(error);
  return parsed.data?.cause.code ?? null;
}
