import { usePluginTranslation } from '@sva/plugin-sdk';
import {
  ContentMediaPickerOverlay,
  useContentMediaPicker,
  type MainserverGalleryMediaDraft,
} from '@sva/studio-ui-react';
import { useJobAccess } from './jobs.access.js';
import type { JobInput } from './contract.js';

export type JobMediaDraft = JobInput['mediaContents'][number] & MainserverGalleryMediaDraft;

export function useJobMediaPicker(onSelect: (media: JobMediaDraft) => void, canEditContent = true) {
  const { permissionActions } = useJobAccess();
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

export function JobMediaOverlay({
  media,
  onAddManual,
}: Readonly<{
  media: ReturnType<typeof useJobMediaPicker>;
  onAddManual: (persistentUrl?: string) => string;
}>) {
  const translate = usePluginTranslation('jobs');
  return (
    <ContentMediaPickerOverlay media={media} onAddManual={onAddManual} translate={translate} />
  );
}
