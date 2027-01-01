import { z } from 'zod';
export const thingsBoardDraftSchema = z.strictObject({
  type: z.literal('thingsboard'),
  name: z.string().trim().min(1).max(120),
  enabled: z.boolean(),
  config: z.strictObject({
    origin: z.string().trim().max(512).url(),
    apiKey: z
      .string()
      .trim()
      .max(4096)
      .regex(/^[!-~]*$/),
  }),
});
