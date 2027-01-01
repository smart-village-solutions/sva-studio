import type { ContentJsonValue } from '@sva/core';
import { z } from 'zod';

const HTTPS_URL_ERROR = 'Es sind nur HTTPS-URLs erlaubt.';
const NEWS_CATEGORY_LENGTH_ERROR = 'Die Kategorie darf maximal 128 Zeichen enthalten.';

const httpsUrlSchema = z
  .string()
  .url('URL ist ungültig.')
  .refine((value) => {
    try {
      return new URL(value).protocol === 'https:';
    } catch {
      return false;
    }
  }, HTTPS_URL_ERROR);

const newsPayloadSchema = z.object({
  imageUrl: httpsUrlSchema.optional(),
  externalUrl: httpsUrlSchema.optional(),
  category: z.string().trim().max(128, NEWS_CATEGORY_LENGTH_ERROR).optional(),
});

type RegisteredContentTypeDefinition = {
  readonly payloadSchema: z.ZodType<ContentJsonValue>;
  readonly sanitizePayload?: (payload: ContentJsonValue) => ContentJsonValue;
};

const newsContentTypeDefinition: RegisteredContentTypeDefinition = {
  payloadSchema: newsPayloadSchema as z.ZodType<ContentJsonValue>,
};

const registry = new Map<string, RegisteredContentTypeDefinition>([
  [
    'measurement-stations.station',
    {
      payloadSchema: z.strictObject({
        network: z.string().trim().min(1).max(128),
        description: z.string().trim().max(2000),
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
  usage: z.enum(['', 'RA','G','A','AG','B','VB','GB','SST','FP']).optional(),
  vegetation: z.string().trim().max(250).optional(),
  guidance: z.string().trim().max(600).optional(),
  photo: z.enum(['','park','orchard','garden','field']).or(z.string().regex(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.(?:jpg|png|webp)$/)).optional(),
  photoAlt: z.string().trim().max(180).optional(),
  sensor: z.string().trim().max(250).optional(),
  installation: z.string().trim().max(500).optional(),
  maintenance: z.string().trim().max(1000).optional(),
  operation: z.enum(['','active','service','inactive']).optional(),
      }).refine(value=>Boolean(value.photo)===Boolean(value.photoAlt)),
    },
  ],
  ['news.article', newsContentTypeDefinition],
  ['news', newsContentTypeDefinition],
]);

export const validateContentTypePayload = (
  contentType: string,
  payload: ContentJsonValue
): { ok: true; payload: ContentJsonValue } | { ok: false; message: string } => {
  const definition = registry.get(contentType);
  if (!definition) {
    return { ok: true, payload };
  }

  const parsed = definition.payloadSchema.safeParse(payload);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return { ok: false, message: firstIssue?.message ?? 'Payload ist ungültig.' };
  }

  return {
    ok: true,
    payload: definition.sanitizePayload ? definition.sanitizePayload(parsed.data) : parsed.data,
  };
};
