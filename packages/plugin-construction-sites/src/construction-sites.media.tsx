import { usePluginTranslation } from '@sva/plugin-sdk';
import {
  ContentMediaPickerOverlay,
  useContentMediaPicker,
  type MainserverGalleryMediaDraft,
} from '@sva/studio-ui-react';
import { useConstructionSiteAccess } from './construction-sites.access.js';
import type { ConstructionSiteInput } from './contract.js';

export type ConstructionSiteMediaDraft = ConstructionSiteInput['mediaContents'][number] &
  MainserverGalleryMediaDraft;

export function useConstructionSiteMediaPicker(
  onSelect: (media: ConstructionSiteMediaDraft) => void,
  canEditContent = true
) {
  const { permissionActions } = useConstructionSiteAccess();
  return useContentMediaPicker({
    canEditContent,
    permissionActions,
    onSelect: ({ id, mimeType, persistentUrl, metadata, localDraft, previewUrl }) =>
      onSelect({
        contentType: mimeType?.startsWith('audio/')
          ? 'audio'
          : mimeType?.startsWith('video/')
            ? 'video'
            : mimeType?.startsWith('image/')
              ? 'image'
              : 'attachement',
        hostMediaAssetId: id,
        ...(localDraft ? { localDraft, previewUrl } : {}),
        sourceUrl: { url: persistentUrl, description: metadata.altText ?? '' },
        captionText: metadata.description ?? '',
        copyright: metadata.copyright ?? '',
      }),
  });
}

export function ConstructionSiteMediaOverlay({
  media,
  onAddManual,
}: Readonly<{
  media: ReturnType<typeof useConstructionSiteMediaPicker>;
  onAddManual: (persistentUrl?: string) => string;
}>) {
  const translate = usePluginTranslation('construction-sites');
  return (
    <ContentMediaPickerOverlay media={media} onAddManual={onAddManual} translate={translate} />
  );
}
