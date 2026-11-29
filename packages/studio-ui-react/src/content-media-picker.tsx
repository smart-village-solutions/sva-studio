import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  contentMediaPickerLibrary,
  listHostMediaAssets,
  resolveContentMediaCapabilities,
  type HostMediaUploadCheckpoint,
} from '@sva/plugin-sdk/content-media';
import { isPersistableContentMediaUrl, revokeBrowserObjectUrl } from './content-media-usage.js';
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
  id: string;
  mimeType: StudioMediaPickerAssetDetail['mimeType'];
  persistentUrl: string;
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

type UploadCheckpoint = { draftId: string; upload: HostMediaUploadCheckpoint };

async function uploadDraft(
  draft: NonNullable<StudioMediaPickerAssetDetail['localDraft']>,
  metadata: StudioMediaPickerAssetDetail['metadata'],
  checkpoint: RefObject<UploadCheckpoint | null>,
  setInitializedDraftId: (id: string) => void
) {
  const uploaded = await contentMediaPickerLibrary.uploadFile({
    fetch,
    file: draft.file,
    visibility: 'public',
    mediaType: 'image',
    editing: draft.editing,
    metadata: {
      ...draft.metadata,
      ...metadata,
      tags: metadata.tags ? [...metadata.tags] : undefined,
    },
    checkpoint: checkpoint.current?.draftId === draft.id ? checkpoint.current.upload : undefined,
    onCheckpoint: (upload) => {
      checkpoint.current = { draftId: draft.id, upload };
      setInitializedDraftId(draft.id);
    },
  });
  return loadAsset(uploaded.assetId);
}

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
  const checkpoint = useRef<UploadCheckpoint | null>(null);
  const [initializedDraftId, setInitializedDraftId] = useState<string | null>(null);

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
    onAccept: async (asset) => {
      let selected = asset;
      const draft = asset.localDraft;
      if (draft) {
        if (!capabilities.canUpload) throw new Error('media_upload_forbidden');
        selected = await uploadDraft(draft, asset.metadata, checkpoint, setInitializedDraftId);
        await refresh();
      }
      if (!selected.persistentUrl || !isPersistableContentMediaUrl(selected.persistentUrl)) {
        throw new Error('media_delivery_unavailable');
      }
      onSelect({
        id: selected.id,
        mimeType: selected.mimeType,
        persistentUrl: selected.persistentUrl,
        metadata: asset.metadata,
      });
      if (draft) revokeBrowserObjectUrl(asset.previewUrl);
    },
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
    isUploadInitialized:
      initializedDraftId !== null && initializedDraftId === picker.reviewAsset?.localDraft?.id,
  };
}

export function ContentMediaPickerOverlay({
  media,
  onAddManual,
  translate,
}: Readonly<{
  media: ReturnType<typeof useContentMediaPicker>;
  onAddManual: (persistentUrl?: string) => string;
  translate: (key: string) => string;
}>) {
  const { assets, picker, capabilities, imagesOnly } = media;
  const feedback = resolveStudioMediaPickerFeedback(
    translate,
    picker.errorCode,
    picker.uploadPhase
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
      isUploadInitialized={media.isUploadInitialized}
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
