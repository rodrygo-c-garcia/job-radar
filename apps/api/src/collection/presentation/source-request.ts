import { z } from 'zod';

/** Body of `PUT /sources/:id`. Rejects the fields it does not know. */
export const sourceRequestSchema = z.strictObject({ enabled: z.boolean() });

export type SourceRequest = z.infer<typeof sourceRequestSchema>;
