import { z } from 'zod';

const port = z.coerce.number().int().min(1).max(65535);

// Only these two words: a typo stops the app instead of turning something on.
const flag = z.enum(['true', 'false']).transform((value) => value === 'true');

// Empty means not set, so a line can stay in the file without a value.
const optionalText = z.string().trim().default('');

const settings = z.object({
  COLLECTION_ENABLED: flag.default(true),
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: port.default(3000),
  POSTGRES_HOST: z.string().min(1).default('127.0.0.1'),
  POSTGRES_PORT: port.default(5433),
  POSTGRES_USER: z.string().min(1),
  POSTGRES_PASSWORD: z.string().min(1),
  POSTGRES_DB: z.string().min(1),
  /** Secret. The alerts are off when these two are empty. */
  TELEGRAM_BOT_TOKEN: optionalText,
  TELEGRAM_CHAT_ID: optionalText,
});

const envSchema = settings.superRefine((env, context) => {
  if (!env.TELEGRAM_BOT_TOKEN === !env.TELEGRAM_CHAT_ID) return;
  context.addIssue({
    code: 'custom',
    path: [env.TELEGRAM_BOT_TOKEN ? 'TELEGRAM_CHAT_ID' : 'TELEGRAM_BOT_TOKEN'],
    message: 'Set both TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID, or neither',
  });
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(source: Record<string, unknown>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    // Only names and reasons: the values may be secrets.
    throw new Error(
      `Invalid environment variables:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}
