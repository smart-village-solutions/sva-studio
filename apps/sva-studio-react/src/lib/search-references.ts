import { z } from 'zod';

const singleLine = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) =>
      [...value].every((character) => {
        const code = character.charCodeAt(0);
        return code >= 32 && code !== 127;
      })
    );

export const searchReferenceFields = z.object({
  title: singleLine(160),
  keywords: z
    .array(singleLine(80))
    .min(1)
    .max(20)
    .transform((terms) => [...new Set(terms)]),
  description: singleLine(500),
  url: singleLine(2048).refine((value) => {
    try {
      const url = new URL(value);
      return (
        value.startsWith('https://') && !value.includes('\\') && !url.username && !url.password
      );
    } catch {
      return false;
    }
  }),
});

const revision = z.number().int().min(1).max(2147483647);
export const referenceIdentity = z.object({ id: z.uuid(), revision });
export const referenceStatus = z.enum(['draft', 'published', 'withdrawn']);
export const saveReference = z.discriminatedUnion('action', [
  searchReferenceFields
    .extend({
      action: z.enum(['draft', 'published']),
      identity: referenceIdentity.optional(),
    })
    .strict(),
  z.object({ action: z.literal('withdrawn'), identity: referenceIdentity }).strict(),
]);

export const referenceList = z.object({
  items: z.array(
    searchReferenceFields.extend({
      id: z.uuid(),
      revision,
      status: referenceStatus,
      indexing: z.enum(['none', 'pending', 'ready', 'failed']),
    })
  ),
  next: z.uuid().optional(),
  configured: z.boolean(),
});
export type SearchReferenceFields = z.infer<typeof searchReferenceFields>;
export type SearchReference = z.infer<typeof referenceList>['items'][number];
export type SaveReference = z.infer<typeof saveReference>;
