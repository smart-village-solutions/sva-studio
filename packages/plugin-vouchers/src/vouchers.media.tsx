import { usePluginTranslation } from '@sva/plugin-sdk';
import { ContentMediaPickerOverlay, useContentMediaPicker } from '@sva/studio-ui-react';
import { useVoucherAccess } from './vouchers.access.js';
import type { VoucherInput } from './vouchers.types.js';

type Media = VoucherInput['mediaContents'][number];

export function useVoucherMediaPicker(onSelect: (media: Media) => void) {
  const { permissionActions } = useVoucherAccess();
  return useContentMediaPicker({
    canEditContent: true,
    imagesOnly: true,
    permissionActions,
    onSelect: ({ id, persistentUrl, metadata }) =>
      onSelect({
        contentType: 'image',
        hostMediaAssetId: id,
        sourceUrl: { url: persistentUrl, description: metadata.altText },
        captionText: metadata.description,
        copyright: metadata.copyright,
      }),
  });
}

export function VoucherMediaOverlay({
  media,
  onAddManual,
}: Readonly<{
  media: ReturnType<typeof useVoucherMediaPicker>;
  onAddManual: (persistentUrl?: string) => string;
}>) {
  const translate = usePluginTranslation('vouchers');
  return (
    <ContentMediaPickerOverlay media={media} onAddManual={onAddManual} translate={translate} />
  );
}
