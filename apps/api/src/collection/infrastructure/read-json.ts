import { z } from 'zod';

/** Throws when it is not as expected. The errors do not quote the answer. */
export function readJson<T>(body: string, schema: z.ZodType<T>): T {
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    throw new Error('is not valid JSON');
  }
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  throw new Error(`has an unexpected shape:\n${z.prettifyError(result.error)}`);
}
