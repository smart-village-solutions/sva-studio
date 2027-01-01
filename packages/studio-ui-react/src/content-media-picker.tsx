import { useCallback, useEffect, useState } from 'react';
import {
  contentMediaPickerLibrary,
  listHostMediaAssets,
  resolveContentMediaCapabilities,
} from '@sva/plugin-sdk/content-media';
import { isPersistableContentMediaUrl, type ContentMediaUsage } from './content-media-usage.js';
import {
  createStudioMediaPickerLabels,
  resolveStudioMediaPickerFeedback,
} from './studio-media-picker-config.js';
import {
  createLocalStudioMediaPickerAsset,
  StudioMediaPickerOverlay,
  useStudioMediaPickerOverlay,
  type StudioMediaPickerAssetDetail,
} from './studio-media-picker-overlay.js';

const editableMetadataFields = ['altText', 'description', 'copyright'] as const;

type SelectedContentMedia = Readonly<{
  id?: string;
  mimeType: StudioMediaPickerAssetDetail['mimeType'];
  persistentUrl: string;
  previewUrl?: string;
  localDraft?: ContentMediaUsage['localDraft'];
  metadata: StudioMediaPickerAssetDetail['metadata'];
}>;

const loadAsset = async (assetId: string): Promise<StudioMediaPickerAssetDetail> => {
  const [asset, delivery] = await Promise.all([
    contentMediaPickerLibrary.getAsset({ fetch, assetId }),
    contentMediaPickerLibrary.getDelivery({ fetch, assetId }),
  ]);
  return {
    id: asset.id,
    instanceId: asset.instanceId,
    hasEditingDocument: asset.hasEditingDocument,
    fileName: contentMediaPickerLibrary.getFileName(asset),
    title: asset.metadata.title ?? '',
    mimeType: asset.mimeType,
    visibility: asset.visibility,
    previewUrl: asset.previewUrl ?? null,
    persistentUrl: delivery.isPublicUrl ? delivery.deliveryUrl : null,
    metadata: {
      title: asset.metadata.title ?? '',
      altText: asset.metadata.altText ?? '',
      description: asset.metadata.description ?? '',
      copyright: asset.metadata.copyright ?? '',
      license: asset.metadata.license ?? '',
      tags: asset.metadata.tags,
      focusPoint: asset.metadata.focusPoint,
    },
  };
};

const toSelectedContentMedia = (asset: StudioMediaPickerAssetDetail): SelectedContentMedia => {
  const { mimeType, metadata, localDraft } = asset;
  if (localDraft) {
    return {
      mimeType,
      persistentUrl: '',
      previewUrl: asset.previewUrl ?? undefined,
      metadata,
      localDraft: {
        ...localDraft,
        metadata: {
          ...localDraft.metadata,
          ...metadata,
          tags: metadata.tags ? [...metadata.tags] : undefined,
        },
      },
    };
  }
  if (!asset.persistentUrl || !isPersistableContentMediaUrl(asset.persistentUrl)) {
    throw new Error('media_delivery_unavailable');
  }
  return { id: asset.id, mimeType, persistentUrl: asset.persistentUrl, metadata };
};

function canAcceptContentMedia(
  asset: StudioMediaPickerAssetDetail,
  capabilities: ReturnType<typeof resolveContentMediaCapabilities>,
  imagesOnly: boolean
): boolean {
  if (!capabilities.canSelect) return false;
  if (asset.localDraft) return capabilities.canUpload;
  return (
    asset.visibility === 'public' &&
    (!imagesOnly || Boolean(asset.mimeType?.startsWith('image/'))) &&
    Boolean(asset.persistentUrl && isPersistableContentMediaUrl(asset.persistentUrl))
  );
}

export function useContentMediaPicker({
  canEditContent,
  permissionActions,
  imagesOnly = false,
  onSelect,
}: Readonly<{
  canEditContent: boolean;
  permissionActions: readonly string[];
  imagesOnly?: boolean;
  onSelect: (asset: SelectedContentMedia) => void;
}>) {
  const capabilities = resolveContentMediaCapabilities({ canEditContent, permissionActions });
  const [assets, setAssets] = useState<Awaited<ReturnType<typeof listHostMediaAssets>>>([]);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      setAssets(await listHostMediaAssets({ fetch, visibility: 'public' }));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const picker = useStudioMediaPickerOverlay({
    loadAsset,
    saveAssetMetadata: async (assetId, metadata) => {
      await contentMediaPickerLibrary.updateAsset({ fetch, assetId, metadata });
      await refresh();
      return loadAsset(assetId);
    },
    isSupportedUploadFile: contentMediaPickerLibrary.isSupportedUploadFile,
    createLocalAsset: createLocalStudioMediaPickerAsset,
    editableMetadataFields,
    persistenceContext: 'content',
    canAcceptAsset: (asset) => canAcceptContentMedia(asset, capabilities, imagesOnly),
    onAccept: (asset) => onSelect(toSelectedContentMedia(asset)),
  });

  useEffect(() => {
    if (picker.open && capabilities.canSelect) void refresh();
  }, [picker.open, capabilities.canSelect, refresh]);

  return {
    assets,
    picker,
    capabilities,
    imagesOnly,
    libraryStatus: { loading, error, onRetry: refresh },
  };
}

export function ContentMediaPickerOverlay({
  media,
  onAddManual,
  translate,
}: Readonly<{
  media: ReturnType<typeof useContentMediaPicker>;
  onAddManual?: (persistentUrl?: string) => string;
  translate: (key: string) => string;
}>) {
  const { assets, picker, capabilities, imagesOnly } = media;
  const feedback = resolveStudioMediaPickerFeedback(
    translate,
    picker.errorCode,
    picker.reviewAsset?.localDraft && picker.uploadPhase === 'success' ? 'idle' : picker.uploadPhase
  );
  return (
    <StudioMediaPickerOverlay
      libraryStatus={media.libraryStatus}
      open={picker.open}
      mode={picker.mode}
      reviewSource={picker.reviewSource}
      assets={assets
        .filter((asset) => !imagesOnly || asset.mimeType?.startsWith('image/'))
        .map((asset) => ({
          id: asset.id,
          fileName: contentMediaPickerLibrary.readFileName(asset),
          title: contentMediaPickerLibrary.readTitle(asset),
          mimeType: asset.mimeType,
          visibility: asset.visibility,
          previewUrl: asset.previewUrl ?? null,
        }))}
      searchValue={picker.searchValue}
      onSearchValueChange={picker.setSearchValue}
      onClose={picker.close}
      onChangeMode={(mode) => (mode === 'upload' ? picker.openUpload() : picker.openLibrary())}
      onAddManual={onAddManual}
      onSelectAsset={(asset) => void picker.selectAsset(asset)}
      uploadPhase={picker.uploadPhase}
      onUploadFile={picker.uploadFile}
      reviewAsset={picker.reviewAsset}
      metadataDraft={picker.metadataDraft}
      onMetadataChange={picker.updateMetadataField}
      onBackFromReview={picker.goBackFromReview}
      onConfirmSelection={(tags) => void picker.confirmSelection(tags)}
      isLoadingReviewAsset={picker.isLoadingReviewAsset}
      isSavingReviewAsset={picker.isSavingReviewAsset}
      canConfirmSelection={picker.canConfirmSelection}
      isMetadataEditable
      visibleMetadataFields={editableMetadataFields}
      persistenceContext="content"
      canEditCentralMetadata={capabilities.canEditAssetMetadata}
      onSaveCentralMetadata={picker.saveCentralMetadata}
      onApplyImageEdit={capabilities.canUpload ? picker.applyImageEdit : undefined}
      onImageFocusChange={picker.updateImageFocus}
      canUpload={capabilities.canUpload}
      feedbackMessage={feedback.message}
      feedbackTone={feedback.tone}
      labels={createStudioMediaPickerLabels(translate)}
    />
  );
}
