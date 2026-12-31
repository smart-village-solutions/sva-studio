import {
  Button,
  ContentMediaPickerOverlay,
  ContentMediaUsageBlock,
  createLocalStudioMediaPickerAsset,
  createManualContentMediaUsage,
  MediaReferenceField,
  StudioMediaImagePreview,
  StudioMediaReferenceRetryAction,
  useStudioMediaPickerOverlay,
  useStudioMediaReferenceSync,
  type ContentMediaUsage,
  type ContentMediaUsageBlockLabels,
  type StudioMediaPickerAssetDetail,
} from '@sva/studio-ui-react';
import { useEffect, useRef, useState } from 'react';

import { t } from '../../i18n';
import type { ExampleProps } from './catalog';

const fixture = (key: string) => t(`uiPatterns.fixture.${key}`);
const localImage = '/logo512.png';

const pickerLabels: Readonly<Record<string, string>> = {
  'messages.mediaPickerTitle': 'mediaTitle',
  'messages.mediaPickerDescription': 'help',
  'messages.mediaPickerLibraryAction': 'library',
  'actions.uploadMedia': 'upload',
  'messages.mediaPickerLinkAction': 'link',
  'messages.mediaPickerReviewMode': 'preview',
  'fields.imageSearch': 'search',
  'fields.imageTags': 'area',
  'messages.mediaPickerLoadError': 'error',
  'messages.mediaPickerLoading': 'loading',
  'messages.imagePickerEmpty': 'noOptions',
  'actions.selectImage': 'select',
  'messages.mediaPickerUploadRegionLabel': 'upload',
  'messages.mediaPickerUploadTitle': 'upload',
  'messages.mediaPickerUploadDescription': 'localFiles',
  'messages.mediaPickerSelectFile': 'file',
  'messages.mediaPickerUploadSupportLabel': 'localFiles',
  'messages.mediaPickerReviewTitle': 'preview',
  'messages.mediaPickerReviewDescription': 'help',
  'fields.title': 'title',
  'messages.mediaPickerAltText': 'altText',
  'fields.description': 'description',
  'fields.mediaCopyright': 'credit',
  'messages.mediaPickerLicense': 'license',
  'actions.back': 'cancel',
  'messages.mediaPickerBackToLibrary': 'library',
  'messages.mediaPickerBackToUpload': 'upload',
  'messages.mediaPickerOpenMediaManagement': 'pluginMedia',
  'messages.mediaPickerUseMedia': 'apply',
  'messages.mediaUploadSuccess': 'uploadReady',
  'messages.mediaUploadError': 'error',
};

const mediaUsageLabels = (): ContentMediaUsageBlockLabels => ({
  title: fixture('mediaTitle'),
  description: fixture('help'),
  empty: fixture('noOptions'),
  actions: {
    add: fixture('upload'),
    remove: fixture('destructive'),
    moveUp: fixture('previous'),
    moveDown: fixture('next'),
    refreshMetadata: fixture('retry'),
    cancel: fixture('cancel'),
    apply: fixture('apply'),
  },
  fields: {
    url: fixture('url'),
    altText: fixture('altText'),
    caption: fixture('description'),
    credit: fixture('credit'),
    license: fixture('license'),
  },
  states: {
    linked: fixture('library'),
    manual: fixture('link'),
    synced: fixture('saved'),
    pending: fixture('loading'),
    missing: fixture('unavailable'),
    additional: fixture('selection'),
    unresolved: fixture('unavailable'),
    failed: fixture('error'),
    previewUnavailable: fixture('unavailable'),
  },
  announcements: { moved: fixture('done'), removed: fixture('done') },
  urlFeedback: {
    upgradedToHttps: fixture('done'),
    insecureHttp: fixture('error'),
    httpsUnavailable: fixture('unavailable'),
    invalid: fixture('error'),
  },
  refresh: {
    title: fixture('retry'),
    description: fixture('help'),
    assetValue: fixture('library'),
    contentValue: fixture('content'),
  },
});

const sampleAsset = (): StudioMediaPickerAssetDetail => ({
  id: 'pattern-media-1',
  fileName: 'logo512.png',
  title: fixture('mediaTitle'),
  mimeType: 'image/png',
  previewUrl: localImage,
  visibility: 'public',
  persistentUrl: localImage,
  metadata: {
    title: fixture('mediaTitle'),
    altText: fixture('imageAlt'),
    description: '',
    copyright: '',
    license: '',
  },
});

export function MediaExample({ state }: ExampleProps) {
  const [selected, setSelected] = useState<string | null>(
    state === 'selected' ? sampleAsset().id : null
  );
  const [usages, setUsages] = useState<readonly ContentMediaUsage[]>([]);
  const [libraryState, setLibraryState] = useState(state);
  const [retryMessage, setRetryMessage] = useState('');
  const autoOpened = useRef(false);
  const nextId = useRef(0);
  const [asset, setAsset] = useState(sampleAsset);
  const addExample = (incoming: StudioMediaPickerAssetDetail) => {
    const id = `pattern-usage-${++nextId.current}`;
    setSelected(incoming.id);
    setUsages((current) => [
      ...current,
      {
        uiId: id,
        assetId: incoming.localDraft ? undefined : incoming.id,
        persistentUrl: incoming.persistentUrl ?? '',
        previewUrl: incoming.previewUrl ?? undefined,
        localDraft: incoming.localDraft,
        altText: incoming.metadata.altText,
        caption: incoming.metadata.description,
        credit: incoming.metadata.copyright,
        role: 'gallery_item',
        sortOrder: current.length,
      },
    ]);
    return id;
  };
  const addManual = (persistentUrl?: string) => {
    const usage = createManualContentMediaUsage({ persistentUrl });
    setUsages((current) => [...current, { ...usage, sortOrder: current.length }]);
    return usage.uiId;
  };
  const picker = useStudioMediaPickerOverlay({
    loadAsset: async () => asset,
    saveAssetMetadata: async (_id, metadata) => {
      const updated = {
        ...asset,
        title: metadata.title ?? asset.title,
        metadata: {
          ...asset.metadata,
          title: metadata.title ?? asset.metadata.title,
          altText: metadata.altText ?? asset.metadata.altText,
          description: metadata.description ?? asset.metadata.description,
          copyright: metadata.copyright ?? asset.metadata.copyright,
          license: metadata.license ?? asset.metadata.license,
        },
      };
      setAsset(updated);
      return updated;
    },
    isSupportedUploadFile: (file) => ['image/png', 'image/jpeg', 'image/webp'].includes(file.type),
    createLocalAsset: createLocalStudioMediaPickerAsset,
    persistenceContext: 'content',
    onAccept: (incoming) => {
      addExample(incoming);
    },
  });
  const sync = useStudioMediaReferenceSync({ mediaUsages: usages, setMediaUsages: setUsages });
  const { openLibrary } = picker;
  useEffect(() => {
    if (state !== 'default' && state !== 'selected' && !autoOpened.current) {
      autoOpened.current = true;
      openLibrary();
    }
  }, [openLibrary, state]);
  useEffect(() => {
    if (libraryState !== 'loading') return;
    const timeout = setTimeout(() => setLibraryState('default'), 1800);
    return () => clearTimeout(timeout);
  }, [libraryState]);

  return (
    <div className="space-y-4">
      <MediaReferenceField
        id="pattern-media"
        label={fixture('mediaTitle')}
        value={selected}
        placeholder={fixture('select')}
        clearLabel={fixture('clear')}
        onChange={setSelected}
        options={[{ assetId: asset.id, label: asset.title }]}
      />
      {selected === asset.id ? (
        <img
          src={localImage}
          alt={fixture('imageAlt')}
          className="size-24 rounded-md border border-border object-contain"
        />
      ) : null}
      <ContentMediaUsageBlock
        usages={usages.map((usage) =>
          !usage.assetId && !usage.localDraft
            ? { ...usage, previewUrl: usage.persistentUrl ? localImage : undefined }
            : usage
        )}
        onChange={setUsages}
        labels={mediaUsageLabels()}
        onOpenUpload={picker.openUpload}
        onOpenLibrary={picker.openLibrary}
        onAddManual={addManual}
        supportedFields={{ altText: true, caption: true, credit: true }}
      />
      <ContentMediaPickerOverlay
        media={{
          picker,
          imagesOnly: true,
          assets: libraryState === 'empty' ? [] : [asset],
          capabilities: { canSelect: true, canUpload: true, canEditAssetMetadata: true },
          libraryStatus: {
            loading: libraryState === 'loading',
            error: libraryState === 'error',
            onRetry: async () => {
              setLibraryState('default');
            },
          },
        }}
        translate={(key) => fixture(pickerLabels[key] ?? 'error')}
        onAddManual={addManual}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          onClick={() => {
            setRetryMessage('');
            sync.consumeSaveResult({
              status: 'reference_failed',
              saved: selected,
              retryReferenceSync: () => Promise.resolve(),
            });
          }}
        >
          {fixture('tryFailure')}
        </Button>
        <StudioMediaReferenceRetryAction
          controller={sync}
          label={fixture('retry')}
          onSuccess={() => setRetryMessage(fixture('saved'))}
          onFailure={() => setRetryMessage(fixture('error'))}
        />
      </div>
      {retryMessage ? <p role="status">{retryMessage}</p> : null}
    </div>
  );
}

export function ImageFocusExample() {
  const [focus, setFocus] = useState({ x: 0.5, y: 0.5 });
  return (
    <StudioMediaImagePreview url={localImage} focus={focus} onFocusChange={setFocus} titleAs="h3" />
  );
}
