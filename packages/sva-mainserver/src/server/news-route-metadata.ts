import { createHash } from 'node:crypto';
import type { SvaMainserverNewsInput, SvaMainserverNewsPayload } from '../types.js';
import { isRecord } from './content-route-core.js';

export const withoutEditorialAuthor = (news: SvaMainserverNewsInput): SvaMainserverNewsInput => {
  const { author, ...newsWithoutAuthor } = news;
  void author;
  return newsWithoutAuthor;
};

const preserveEditorialAuthor = (
  news: SvaMainserverNewsInput,
  existing: { readonly author?: string }
): SvaMainserverNewsInput => ({
  ...withoutEditorialAuthor(news),
  ...(existing.author ? { author: existing.author } : {}),
});

const mergeNewsPayload = (
  news: SvaMainserverNewsInput,
  existing: { readonly payload?: SvaMainserverNewsPayload }
): SvaMainserverNewsInput => {
  const existingPayload = isRecord(existing.payload) ? existing.payload : {};
  if (news.payload === undefined) {
    return { ...news, payload: existingPayload };
  }

  const { wasteLocationKeys: _existingWasteLocationKeys, ...unrelatedExistingPayload } =
    existingPayload;
  void _existingWasteLocationKeys;
  return {
    ...news,
    payload: {
      ...unrelatedExistingPayload,
      ...news.payload,
    },
  };
};

export const preserveExistingNewsMetadata = (
  news: SvaMainserverNewsInput,
  existing: {
    readonly author?: string;
    readonly externalId?: string;
    readonly payload?: SvaMainserverNewsPayload;
    readonly pushNotificationsSentAt?: string;
  }
): SvaMainserverNewsInput => {
  const merged = mergeNewsPayload(
    {
      ...preserveEditorialAuthor(news, existing),
      ...(!news.externalId && existing.externalId ? { externalId: existing.externalId } : {}),
    },
    existing
  );
  if (!existing.pushNotificationsSentAt) return merged;

  const existingPayload = isRecord(existing.payload) ? existing.payload : {};
  const mergedPayload = isRecord(merged.payload) ? merged.payload : {};
  const { wasteLocationKeys: _submittedWasteLocationKeys, ...payloadWithoutWasteTargets } =
    mergedPayload;
  void _submittedWasteLocationKeys;
  return {
    ...merged,
    payload: {
      ...payloadWithoutWasteTargets,
      ...('wasteLocationKeys' in existingPayload
        ? { wasteLocationKeys: existingPayload.wasteLocationKeys }
        : {}),
    },
  };
};

export const newsPushAudience = (news: Pick<SvaMainserverNewsInput, 'categories' | 'payload'>) => {
  const keys = news.payload?.wasteLocationKeys ?? [];
  const locations = keys.map(({ street, zip, city }) => JSON.stringify([street, zip, city]));
  const categories = news.categories?.map((category) => category.name) ?? [];
  return createHash('sha256')
    .update(JSON.stringify([[...new Set(locations)].sort(), [...new Set(categories)].sort()]))
    .digest('hex');
};
