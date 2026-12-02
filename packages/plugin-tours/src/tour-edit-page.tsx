import {
  createMainserverReadHeaders,
  MainserverApiError,
  requestMainserverJson,
  usePluginTranslation,
} from '@sva/plugin-sdk';
import {
  Button,
  StudioDetailPageTemplate,
  StudioDetailTabs,
  type StudioDetailTab,
  StudioErrorState,
  StudioLoadingState,
  type MainserverPrincipalControlModel,
} from '@sva/studio-ui-react';
import { useEffect, useState, type ReactNode } from 'react';

import { TourBasisFields } from './tour-create-fields.js';
import { TourMediaFields } from './tour-create-media.js';
import { Stations } from './tour-create-stations.js';
import {
  audioStopKeys,
  buildTourEdit,
  editableStops,
  preservesAudioStopOrder,
  routeValue,
  tourAudioTarget,
  type EditableTour,
} from './tour-edit-data.js';
import {
  serializeTourAudio,
  TourAudioFields,
  TourAudioPicker,
  TourAudioReferenceStatus,
  useTourAudio,
} from './tour-audio.js';
import { TourRouteFields } from './tour-route-fields.js';
import { useTourSave } from './tour-save.js';

type EditProps = {
  id: string;
  principalControl: MainserverPrincipalControlModel;
  canSave: boolean;
  lifecyclePending: boolean;
  actions: (disabled?: boolean) => ReactNode;
  feedback: ReactNode;
  publicationStatus?: string;
  readOnly: ReactNode;
  onSaved: () => void;
  onDraftChange: (hasDraft: boolean) => void;
};
type TourTab = 'basis' | 'route' | 'stops' | 'media';
type EditorData = { tour: EditableTour; contextBinding: string };
type EditState = { data: EditorData } | { error: 'forbidden' | 'notFound' | 'error' };

function useEditableTour(id: string, principal: MainserverPrincipalControlModel['value']) {
  const [result, setResult] = useState<EditState>();
  useEffect(() => {
    const abort = new AbortController();
    const complete = (result: EditState) => {
      if (!abort.signal.aborted) setResult(result);
    };
    let contextBinding: string | undefined;
    void requestMainserverJson<{ data: EditableTour }>({
      url: `/api/v1/mainserver/tours/${encodeURIComponent(id)}/editor`,
      init: {
        headers: createMainserverReadHeaders(principal),
        signal: abort.signal,
        cache: 'no-store',
      },
      onResponse: (response) => {
        contextBinding = response.contextBinding;
      },
    }).then(
      ({ data }) => {
        complete(contextBinding ? { data: { tour: data, contextBinding } } : { error: 'error' });
      },
      (error: unknown) => {
        const code = error instanceof MainserverApiError ? error.code : undefined;
        complete({
          error: code === 'not_found' ? 'notFound' : code === 'forbidden' ? 'forbidden' : 'error',
        });
      }
    );
    return () => abort.abort();
  }, [id, principal]);
  return result;
}

type EditFormProps = Pick<
  EditProps,
  | 'principalControl'
  | 'canSave'
  | 'lifecyclePending'
  | 'actions'
  | 'feedback'
  | 'publicationStatus'
  | 'onDraftChange'
> & {
  snapshot: EditorData;
  saved: boolean;
  onSaved: (tour: EditableTour) => void;
  activeTab: TourTab;
  setActiveTab: (tab: TourTab) => void;
};

function useEditTourForm({
  snapshot,
  principalControl,
  canSave,
  onSaved,
  onDraftChange,
}: EditFormProps) {
  const { tour, contextBinding } = snapshot;
  const [stops, setStops] = useState(() => editableStops(tour));
  const markAudioChanged: () => void = () => save.markChanged();
  const audio = useTourAudio(tour, canSave, markAudioChanged);
  const targets = [tourAudioTarget, ...stops.map(({ key }) => key)];
  const syncReferences = audio.shouldSync(targets);
  const referencesReady = audio.referenceStatus === 'ready';
  const lockedAudioStops = referencesReady ? undefined : audioStopKeys(tour);
  const maySave =
    canSave &&
    (!lockedAudioStops ||
      (!audio.audioChanged && preservesAudioStopOrder(stops, lockedAudioStops)));
  const save = useTourSave<EditableTour>({
    url: `/api/v1/mainserver/tours/${encodeURIComponent(tour.id)}`,
    method: 'PATCH',
    principalControl,
    contextBinding,
    media: {
      usages:
        referencesReady && (audio.audioChanged || syncReferences) ? audio.usagesFor(targets) : [],
      instanceId: audio.mediaInstanceId,
      syncReferences,
    },
    buildBody: (form, resolutions) => {
      const update = buildTourEdit(
        form,
        stops,
        tour,
        referencesReady && audio.audioChanged
          ? serializeTourAudio(audio.audio, targets, resolutions)
          : undefined
      );
      return Object.keys(update.patch).length > 0 ? update : undefined;
    },
    onSaved,
    onDraftChange,
    mediaPickerOpen: audio.picker.open,
    closeMediaPicker: audio.picker.close,
  });
  return { audio, stops, setStops, save, lockedAudioStops, maySave };
}

function EditForm(props: EditFormProps) {
  const { snapshot, saved, canSave, principalControl, activeTab, setActiveTab } = props;
  const { tour } = snapshot;
  const pt = usePluginTranslation('tours');
  const { audio, stops, setStops, save, lockedAudioStops, maySave } = useEditTourForm(props);
  const { principal, busy, dirty, error, submit, markChanged, referenceSyncPending } = save;
  const storedStops = new Map(tour.tourStops.map((stop) => [stop.id, stop]));
  const disabled = busy || props.lifecyclePending;
  return (
    <StudioDetailPageTemplate
      title={tour.name || pt('edit')}
      description={props.publicationStatus}
      actions={props.actions(dirty || busy)}
      primaryAction={
        <Button
          form="tour-edit-form"
          type="submit"
          disabled={disabled || !dirty || !maySave || error === 'editConflict'}
        >
          {pt('save')}
        </Button>
      }
    >
      {props.feedback}
      <form
        id="tour-edit-form"
        className="space-y-5"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (disabled || !maySave || error === 'editConflict') return;
          const invalid = event.currentTarget.querySelector<
            HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
          >(':is(input, select, textarea):invalid');
          if (invalid) {
            // Reveal the invalid field before asking the browser to focus it.
            const tab = invalid.closest<HTMLElement>('[data-tour-tab]')?.dataset.tourTab as
              TourTab | undefined;
            if (tab) setActiveTab(tab);
            requestAnimationFrame(() => invalid.reportValidity());
            return;
          }
          void submit(event);
        }}
      >
        {error ? <StudioErrorState>{pt(error)}</StudioErrorState> : null}
        {saved && !dirty ? <p role="status">{pt('saved')}</p> : null}
        {canSave ? <TourAudioReferenceStatus editor={audio} /> : null}
        <fieldset disabled={disabled || referenceSyncPending || !canSave}>
          <StudioDetailTabs<TourTab>
            ariaLabel={pt('editorTabs')}
            value={activeTab}
            onValueChange={setActiveTab}
            keepMounted="all"
            tabs={(
              [
                {
                  id: 'basis',
                  label: pt('basis'),
                  icon: 'basis',
                  panel: (
                    <TourBasisFields
                      pt={pt}
                      busy={disabled}
                      principal={principal}
                      principalControl={principalControl}
                      existing={tour}
                      onDescriptionChange={markChanged}
                    />
                  ),
                },
                {
                  id: 'route',
                  label: pt('routeAndLocation'),
                  icon: 'route',
                  panel: (
                    <TourRouteFields
                      pt={pt}
                      initialRoute={routeValue(tour)}
                      addresses={tour.addresses}
                    />
                  ),
                },
                {
                  id: 'stops',
                  label: pt('stops'),
                  icon: 'mapPin',
                  panel: (
                    <Stations
                      pt={pt}
                      stops={stops}
                      lockedAudioStops={lockedAudioStops}
                      setStops={(next) => {
                        markChanged();
                        setStops(next);
                      }}
                      renderAudio={(stop) => (
                        <TourAudioFields
                          editor={audio}
                          target={stop.key}
                          inherited={
                            stop.id
                              ? storedStops.get(stop.id)?.inheritedPoiMediaContents
                              : undefined
                          }
                        />
                      )}
                    />
                  ),
                },
                {
                  id: 'media',
                  label: pt('media'),
                  icon: 'content',
                  panel: (
                    <div className="space-y-5">
                      {tour.tourImage !== undefined ? (
                        <TourMediaFields
                          pt={pt}
                          instanceId={audio.mediaInstanceId}
                          existing={tour.tourImage}
                        />
                      ) : null}
                      <TourAudioFields editor={audio} target={tourAudioTarget} />
                    </div>
                  ),
                },
              ] satisfies StudioDetailTab<TourTab>[]
            ).map(({ panel, ...tab }) => ({
              ...tab,
              title: null,
              panel: (
                <div data-tour-tab={tab.id} onChange={markChanged}>
                  {panel}
                </div>
              ),
            }))}
          />
        </fieldset>
        <TourAudioPicker editor={audio} />
      </form>
    </StudioDetailPageTemplate>
  );
}

function LoadedEditor({ initial, onSaved, ...props }: EditProps & { initial: EditorData }) {
  const [activeTab, setActiveTab] = useState<TourTab>('basis');
  const [saved, setSaved] = useState<{ tour: EditableTour; version: number }>();
  return (
    <EditForm
      {...props}
      key={saved?.version ?? 0}
      snapshot={saved ? { ...initial, tour: saved.tour } : initial}
      saved={!!saved}
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      onSaved={(tour) => {
        setSaved((previous) => ({ tour, version: (previous?.version ?? 0) + 1 }));
        onSaved();
      }}
    />
  );
}

export function TourEditPage(props: EditProps) {
  const pt = usePluginTranslation('tours');
  const result = useEditableTour(props.id, props.principalControl.value);
  if (result && 'data' in result) return <LoadedEditor initial={result.data} {...props} />;
  if (result && result.error !== 'error') return props.readOnly;
  return (
    <StudioDetailPageTemplate title={pt('edit')} actions={props.actions()}>
      {props.feedback}
      {result ? (
        <StudioErrorState>{pt(result.error)}</StudioErrorState>
      ) : (
        <StudioLoadingState>{pt('loading')}</StudioLoadingState>
      )}
    </StudioDetailPageTemplate>
  );
}
