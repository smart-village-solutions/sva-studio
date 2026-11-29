import { usePluginTranslation } from '@sva/plugin-sdk';
import { ContentMediaPickerOverlay, useContentMediaPicker } from '@sva/studio-ui-react';
import { useJobAccess } from './jobs.access.js';
import type { JobInput } from './contract.js';

type Media = JobInput['mediaContents'][number];

export function useJobMediaPicker(onSelect: (media: Media) => void, canEditContent = true) {
  const { permissionActions } = useJobAccess();
  return useContentMediaPicker({
    canEditContent,
    permissionActions,
    onSelect: ({ id, mimeType, persistentUrl, metadata }) =>
      onSelect({
        contentType: mimeType?.startsWith('audio/')
          ? 'audio'
          : mimeType?.startsWith('video/')
            ? 'video'
            : mimeType?.startsWith('image/')
              ? 'image'
              : 'attachement',
        hostMediaAssetId: id,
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
