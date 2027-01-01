import { getHostMapGeocodingConfig } from '@sva/plugin-sdk';
import {
  Button,
  ContentOwnershipPanel,
  ContentOwnershipPanelSlot,
  ContentOwnershipSlotsProvider,
  IconPicker,
  MainserverDeviationSummary,
  MainserverPrincipalControl,
  RichTextHtmlEditor,
  StudioContentHistory,
  StudioJobSummaryCard,
  StudioLoadingState,
  StudioLocationMap,
  StudioCoordinateFields,
  type StudioLocationMapRuntime,
  StudioNotice,
  StudioTableQueryProvider,
  StudioTechnicalStatusPanel,
} from '@sva/studio-ui-react';
import { useEffect, useRef, useState, type ComponentType } from 'react';

import { t } from '../../i18n';
import { ownershipPanelLabels } from '../../routing/mainserver-resource-principal';
import type { ExampleProps } from './catalog';
import { ImageFocusExample, MediaExample } from './media-examples';

const fixture = (key: string) => t(`uiPatterns.fixture.${key}`);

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

function MapExample() {
  const [point, setPoint] = useState({ latitude: '', longitude: '' });
  const [map, setMap] = useState<{ runtime: StudioLocationMapRuntime; styleUrl: string }>();
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void getHostMapGeocodingConfig()
      .then(async (config) => {
        if (config.killSwitchEnabled || !config.styleUrl) throw Error('map_disabled');
        const [runtime, worker] = await Promise.all([
          import('maplibre-gl'),
          import('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'),
          import('maplibre-gl/dist/maplibre-gl.css'),
        ]);
        if (active) {
          runtime.setWorkerUrl(worker.default);
          setMap({ runtime, styleUrl: config.styleUrl });
        }
      })
      .catch(() => {
        if (active) setError('map_error');
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <div className="space-y-3">
      {map && (
        <StudioLocationMap
          {...map}
          {...point}
          preferenceKey={null}
          mapT={(key) => t(`shared.${key}`)}
          onCoordinatesChange={setPoint}
          onError={setError}
        />
      )}
      {error && <p role="status">{fixture('mapUnavailable')}</p>}
      <StudioCoordinateFields
        idPrefix="example"
        {...point}
        summary={fixture('coordinates')}
        latitudeLabel={fixture('latitude')}
        longitudeLabel={fixture('longitude')}
        onLatitudeChange={(latitude) => setPoint({ ...point, latitude })}
        onLongitudeChange={(longitude) => setPoint({ ...point, longitude })}
      />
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
