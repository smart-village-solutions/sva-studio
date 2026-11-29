import { normalizeMediaMetadataPatch } from '@sva/media';
import { useEffect, useRef } from 'react';
import {
  ContentMediaSaveError,
  saveContentWithHostMediaReferences,
} from '@sva/plugin-sdk/content-media';
import {
  contentMediaUsagesToLocalDrafts,
  resolveContentMediaUsageDrafts,
} from './content-media-drafts.js';
import {
  contentMediaUsageToReference,
  isPersistableContentMediaUrl,
  revokeBrowserObjectUrl,
  type ContentMediaUsage,
} from './content-media-usage.js';

export type MainserverContentMedia = Readonly<Record<string, unknown>> & {
  readonly captionText?: string;
  readonly copyright?: string;
  readonly contentType?: string;
  readonly height?: number | string;
  readonly width?: number | string;
  readonly sourceUrl?: Readonly<Record<string, unknown>> & {
    readonly url?: string;
    readonly description?: string;
  };
};

export const readMainserverMediaFocusPoint = (
  payload: unknown
): ContentMediaUsage['focusPoint'] => {
  if (!payload || typeof payload !== 'object' || !('focusPoint' in payload)) return undefined;
  const point = payload.focusPoint;
  if (point === null) return null;
  if (!point || typeof point !== 'object' || !('x' in point) || !('y' in point)) return undefined;
  const { x, y } = point;
  if (typeof x !== 'number' || typeof y !== 'number') return undefined;
  try {
    return normalizeMediaMetadataPatch({ focusPoint: { x, y } }).focusPoint;
  } catch {
    return undefined;
  }
};

export const mainserverContentMediaToUsages = (
  mediaContents: readonly MainserverContentMedia[],
  references: readonly Readonly<{
    assetId?: string;
    status: ContentMediaUsage['referenceStatus'];
  }>[] = [],
  role = 'gallery_item'
): readonly ContentMediaUsage[] =>
  mediaContents.map((media, sortOrder) => ({
    uiId: `mainserver-media-${sortOrder}-${encodeURIComponent(media.sourceUrl?.url ?? '')}`,
    assetId: references[sortOrder]?.assetId,
    persistentUrl: media.sourceUrl?.url?.trim() ?? '',
    altText: media.sourceUrl?.description?.trim() ?? '',
    caption: media.captionText?.trim() ?? '',
    credit: media.copyright?.trim() ?? '',
    focusPoint: readMainserverMediaFocusPoint(media.payload),
    role,
    sortOrder,
    referenceStatus:
      references[sortOrder]?.status ?? (references.length > 0 ? 'missing' : 'pending'),
    additionalData: {
      original: media,
      contentType: media.contentType ?? '',
      width: media.width,
      height: media.height,
    },
  }));

export const contentMediaUsagesToMainserver = (
  usages: readonly ContentMediaUsage[]
): readonly MainserverContentMedia[] =>
  usages.map((usage) => {
    const original =
      typeof usage.additionalData?.original === 'object' && usage.additionalData.original !== null
        ? (usage.additionalData.original as MainserverContentMedia)
        : {};
    const originalSource =
      typeof original.sourceUrl === 'object' && original.sourceUrl !== null
        ? original.sourceUrl
        : {};
    const focus = normalizeMediaMetadataPatch({ focusPoint: usage.focusPoint });
    return {
      ...original,
      ...(focus.focusPoint !== undefined
        ? {
            payload: {
              ...(typeof original.payload === 'object' &&
              original.payload !== null &&
              !Array.isArray(original.payload)
                ? original.payload
                : {}),
              focusPoint: focus.focusPoint,
            },
          }
        : {}),
      captionText: usage.caption,
      copyright: usage.credit,
      contentType:
        typeof usage.additionalData?.contentType === 'string'
          ? usage.additionalData.contentType
          : undefined,
      height:
        typeof usage.additionalData?.height === 'number' ||
        typeof usage.additionalData?.height === 'string'
          ? usage.additionalData.height
          : undefined,
      width:
        typeof usage.additionalData?.width === 'number' ||
        typeof usage.additionalData?.width === 'string'
          ? usage.additionalData.width
          : undefined,
      sourceUrl: { ...originalSource, url: usage.persistentUrl, description: usage.altText },
    };
  });

export type MainserverGalleryMediaDraft = Pick<ContentMediaUsage, 'localDraft' | 'previewUrl'>;

type GalleryRow = MainserverGalleryMediaDraft & {
  readonly hostMediaAssetId?: string;
  readonly sourceUrl: { readonly url: string; readonly description?: string };
  readonly captionText?: string;
  readonly copyright?: string;
};

export const mainserverGalleryRowToUsage = (
  media: GalleryRow,
  uiId: string,
  sortOrder: number
): ContentMediaUsage => ({
  uiId,
  assetId: media.hostMediaAssetId,
  persistentUrl: media.sourceUrl.url,
  altText: media.sourceUrl.description ?? '',
  caption: media.captionText ?? '',
  credit: media.copyright ?? '',
  localDraft: media.localDraft,
  previewUrl: media.previewUrl,
  role: 'gallery_item',
  sortOrder,
  referenceStatus: media.hostMediaAssetId || media.localDraft ? 'pending' : 'synced',
});

export function toPersistableGalleryRow<TMedia extends MainserverGalleryMediaDraft>(
  media: TMedia
): Omit<TMedia, 'localDraft' | 'previewUrl'> {
  const row: Omit<TMedia, 'localDraft' | 'previewUrl'> & {
    localDraft?: ContentMediaUsage['localDraft'];
    previewUrl?: string;
  } = { ...media };
  delete row.localDraft;
  delete row.previewUrl;
  return row;
}

export function mainserverGalleryValidationPath(
  path: readonly PropertyKey[],
  media: readonly MainserverGalleryMediaDraft[]
): string {
  const [field, index, ...parts] = path;
  if (field !== 'mediaContents' || typeof index !== 'number') return path.join('.');
  const positions = media.flatMap((row, position) => (row.localDraft ? [] : [position]));
  return [field, positions[index] ?? index, ...parts].join('.');
}

export function useMainserverGalleryPreviews(media: readonly MainserverGalleryMediaDraft[]) {
  const current = useRef<ReadonlySet<string>>(new Set());
  useEffect(() => {
    const next = new Set(media.flatMap((row) => (row.previewUrl ? [row.previewUrl] : [])));
    for (const url of current.current) {
      if (!next.has(url)) revokeBrowserObjectUrl(url);
    }
    current.current = next;
  }, [media]);
  useEffect(
    () => () => {
      for (const url of current.current) revokeBrowserObjectUrl(url);
    },
    []
  );
}

export async function saveMainserverGalleryWithLocalDrafts<TMedia extends GalleryRow, TSaved>({
  media,
  targetType,
  getTargetId,
  save,
}: Readonly<{
  media: readonly TMedia[];
  targetType: string;
  getTargetId: (saved: TSaved) => string;
  save: (
    media: Omit<TMedia, 'localDraft' | 'previewUrl'>[],
    operationId: string
  ) => Promise<TSaved>;
}>) {
  const usages = media.map((row, index) =>
    mainserverGalleryRowToUsage(row, row.localDraft?.id ?? String(index), index)
  );
  return saveContentWithHostMediaReferences({
    fetch: globalThis.fetch.bind(globalThis),
    targetType,
    getTargetId,
    drafts: contentMediaUsagesToLocalDrafts(usages),
    references: usages.flatMap((usage) => contentMediaUsageToReference(usage) ?? []),
    saveContent: (resolutions, context) => {
      if (!context) throw new Error('Missing gallery media operation');
      const resolved = resolveContentMediaUsageDrafts(usages, resolutions);
      const selections = media.map((item, index) => {
        const row = toPersistableGalleryRow(item);
        if (!item.localDraft) return row;
        const usage = resolved[index];
        if (!usage?.assetId || !isPersistableContentMediaUrl(usage.persistentUrl)) {
          const error = new Error('media_delivery_unavailable');
          throw Object.assign(error, { mutationOutcome: 'not_applied' });
        }
        return {
          ...row,
          hostMediaAssetId: usage.assetId,
          sourceUrl: { ...row.sourceUrl, url: usage.persistentUrl },
        };
      });
      return save(selections, context.operationId);
    },
  }).catch((error: unknown) => {
    if (
      error instanceof ContentMediaSaveError &&
      error.status === 'cleanup_pending' &&
      'cause' in error
    )
      throw error.cause;
    throw error;
  });
}
