import { mapstickResourcePath } from '@sva/core';
import {
  Button,
  ContentMediaPickerOverlay,
  ContentMediaUsageBlock,
  ContentOwnershipPanel,
  ContentOwnershipPanelSlot,
  ContentOwnershipSlotsProvider,
  createLocalStudioMediaPickerAsset,
  createManualContentMediaUsage,
  IconPicker,
  MainserverDeviationSummary,
  MainserverPrincipalControl,
  MediaReferenceField,
  RichTextHtmlEditor,
  StudioContentHistory,
  StudioJobSummaryCard,
  StudioLoadingState,
  StudioMapStyleControl,
  StudioMediaImagePreview,
  StudioMediaReferenceRetryAction,
  StudioNotice,
  StudioTableQueryProvider,
  StudioTechnicalStatusPanel,
  useStudioMapStyle,
  useStudioMediaPickerOverlay,
  useStudioMediaReferenceSync,
  type ContentMediaUsage,
  type ContentMediaUsageBlockLabels,
  type StudioMediaPickerAssetDetail,
} from '@sva/studio-ui-react';
import { useEffect, useRef, useState, type ComponentType } from 'react';

import { t } from '../../i18n';
import { ownershipPanelLabels } from '../../routing/mainserver-resource-principal';
import type { ExampleProps } from './catalog';

const fixture = (key: string) => t(`uiPatterns.fixture.${key}`);
const localImage = '/logo512.png';

function IconExample({ state }: ExampleProps) {
  const [value, setValue] = useState(state === 'empty' ? '' : 'map-pin');
  return (
    <IconPicker
      id="pattern-icon-picker"
      label={t('uiPatterns.examples.icon-picker.title')}
      value={value}
      onValueChange={setValue}
      placeholder={fixture('select')}
      searchLabel={fixture('search')}
      emptyText={fixture('noOptions')}
      moreLabel={fixture('more')}
      disabled={state === 'disabled'}
      readOnly={state === 'readonly'}
      error={state === 'error' ? fixture('error') : undefined}
    />
  );
}

function TechnicalStatusExample({ state }: ExampleProps) {
  const [value, setValue] = useState<'organization' | 'user'>('organization');
  const [status, setStatus] = useState(state);
  const tone =
    status === 'error' || status === 'warning' || status === 'success' ? status : 'neutral';
  return (
    <div className="space-y-4">
      <StudioTechnicalStatusPanel
        title={fixture('connection')}
        description={fixture('help')}
        statusLabel={fixture(tone === 'error' ? 'notConnected' : 'connected')}
        statusTone={tone}
        actions={
          <Button variant="secondary" onClick={() => setStatus('success')}>
            {fixture('retry')}
          </Button>
        }
      />
      <StudioJobSummaryCard
        title={fixture('sync')}
        statusLabel={t(`uiPatterns.states.${status}`)}
        statusTone={tone}
      />
      {status === 'loading' ? <StudioLoadingState>{fixture('loading')}</StudioLoadingState> : null}
      <MainserverPrincipalControl
        id="pattern-principal"
        label={fixture('owner')}
        value={value}
        onChange={setValue}
        options={[
          { value: 'organization', label: fixture('ownerName') },
          { value: 'user', label: fixture('actor') },
        ]}
      />
      <MainserverDeviationSummary
        title={fixture('changed')}
        titleLevel={3}
        deviations={[{ fieldGroup: 'title' }]}
        fieldLabel={fixture}
      />
    </div>
  );
}

function RichTextExample({ state }: ExampleProps) {
  const [value, setValue] = useState(() => `<p>${fixture('longText')}</p>`);
  return (
    <div className="space-y-2">
      <p id="pattern-rich-text-label" className="text-sm font-semibold">
        {fixture('body')}
      </p>
      <RichTextHtmlEditor
        id="pattern-rich-text"
        labelId="pattern-rich-text-label"
        value={value}
        onChange={setValue}
        disabled={state === 'disabled'}
        readOnly={state === 'readonly'}
        blockTypeOptions={[
          { value: 'paragraph', label: fixture('paragraph') },
          { value: 'heading-2', label: fixture('heading') },
        ]}
        toolbarLabels={{
          mode: fixture('activeMode'),
          visualMode: fixture('preview'),
          htmlMode: fixture('html'),
          blockType: fixture('paragraph'),
          bulletList: fixture('unordered'),
          orderedList: fixture('ordered'),
          bold: fixture('bold'),
          italic: fixture('italic'),
          underline: fixture('underline'),
          clearFormatting: fixture('clearFormatting'),
          undo: fixture('undo'),
          redo: fixture('redo'),
          link: fixture('link'),
          linkPrompt: fixture('url'),
        }}
      />
    </div>
  );
}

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

function MediaExample({ state }: ExampleProps) {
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

function ImageFocusExample() {
  const [focus, setFocus] = useState({ x: 0.5, y: 0.5 });
  return (
    <StudioMediaImagePreview url={localImage} focus={focus} onFocusChange={setFocus} titleAs="h3" />
  );
}

function MapExample() {
  const map = useStudioMapStyle(`${mapstickResourcePath}/styles/osm-bright/style.json`, null);
  const style = map.styleUrl.split('/').at(-2) ?? 'osm-bright';
  return (
    <div
      className={`relative flex min-h-56 items-center justify-center rounded-lg border border-border ${style === 'osm-bright' ? 'bg-muted' : 'bg-accent'}`}
    >
      <StudioMapStyleControl
        styleUrl={map.styleUrl}
        onChange={map.chooseStyle}
        t={(key) => t(`shared.${key}`)}
      />
      <div className="rounded-md border border-border bg-card p-3 text-center">
        <p className="font-semibold">{fixture('mapPlace')}</p>
        <p className="text-sm text-muted-foreground" role="status">
          {t(`shared.studioMap.styles.${style}`)}
        </p>
      </div>
    </div>
  );
}

function OwnershipExample({ state }: ExampleProps) {
  const [name, setName] = useState(() => fixture(state === 'success' ? 'ownerOther' : 'ownerName'));
  const [fail, setFail] = useState(state === 'error');
  const labels = ownershipPanelLabels();
  return (
    <div className="space-y-3">
      <ContentOwnershipSlotsProvider
        value={{
          panel: (
            <ContentOwnershipPanel
              supported
              canTransfer
              currentOwner={{ displayName: name, principalType: 'organization' }}
              labels={{ ...labels, authorEffect: t('content.ownership.localAuthorEffect') }}
              loadTargets={async ({ type, search }) => {
                const target = fixture(type === 'organization' ? 'ownerOther' : 'actor');
                const matches =
                  !search || target.toLocaleLowerCase().includes(search.toLocaleLowerCase());
                const items = matches
                  ? [{ displayName: target, principal: { type, id: `example-${type}` } }]
                  : [];
                return { items, total: items.length };
              }}
              onTransfer={async (target) => {
                if (fail) {
                  setFail(false);
                  throw new Error('demo-transfer-failed');
                }
                setName(target.displayName);
              }}
            />
          ),
        }}
      >
        <ContentOwnershipPanelSlot />
      </ContentOwnershipSlotsProvider>
      {state === 'success' ? <StudioNotice tone="success" title={labels.success} /> : null}
    </div>
  );
}

function HistoryExample({ state }: ExampleProps) {
  const [loading, setLoading] = useState(state === 'loading');
  const failNext = useRef(state === 'error');
  return (
    <StudioTableQueryProvider scope={0}>
      <StudioContentHistory
        contentId={loading ? 'example-history-pending' : 'example-history'}
        contentType="ui-patterns"
        loadHistory={async (_id, signal) => {
          // A cancelled request must not consume the simulated failure.
          await Promise.resolve();
          signal.throwIfAborted();
          if (loading) {
            await new Promise<void>((_resolve, reject) => {
              signal.addEventListener('abort', () => reject(signal.reason), { once: true });
            });
          }
          if (failNext.current) {
            failNext.current = false;
            throw new Error('demo-history-failed');
          }
          if (state === 'empty') return [];
          return [
            {
              id: 'example-1',
              action: 'updated',
              actor: fixture('actor'),
              changedFields: ['title'],
              createdAt: '2026-05-12T10:00:00Z',
              summary: fixture('changed'),
            },
          ];
        }}
        labels={{
          loading: fixture('loading'),
          error: fixture('error'),
          empty: fixture('noRows'),
          createHint: fixture('help'),
          tableLabel: fixture('history'),
          time: fixture('date'),
          action: fixture('variant'),
          actor: fixture('actor'),
          summary: fixture('description'),
          emptySummary: fixture('noRows'),
        }}
        formatAction={() => fixture('edit')}
        formatField={fixture}
      />
      {loading ? (
        <Button className="mt-3" variant="secondary" onClick={() => setLoading(false)}>
          {fixture('finishLoading')}
        </Button>
      ) : null}
    </StudioTableQueryProvider>
  );
}

const examples: Readonly<Record<string, ComponentType<ExampleProps>>> = {
  'icon-picker': IconExample,
  'technical-status': TechnicalStatusExample,
  'rich-text': RichTextExample,
  media: MediaExample,
  'image-focus': ImageFocusExample,
  map: MapExample,
  ownership: OwnershipExample,
  history: HistoryExample,
};

export default function SpecializedExamples(props: ExampleProps) {
  const Example = examples[props.id];
  return <Example {...props} />;
}
