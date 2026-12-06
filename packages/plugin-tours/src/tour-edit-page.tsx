import {
  createMainserverReadHeaders,
  MainserverApiError,
  requestMainserverJson,
  usePluginTranslation,
} from '@sva/plugin-sdk';
import {
  Button,
  StudioDetailPageTemplate,
  StudioErrorState,
  StudioLoadingState,
  type MainserverPrincipalControlModel,
} from '@sva/studio-ui-react';
import { useEffect, useState, type ReactNode } from 'react';
import {
  audioStopKeys,
  buildTourEdit,
  editableStops,
  preservesAudioStopOrder,
  tourAudioTarget,
  type EditableTour,
} from './tour-edit-data.js';
import {
  serializeTourAudio,
  TourAudioPicker,
  TourAudioReferenceStatus,
  useTourAudio,
} from './tour-audio.js';
import { revealInvalidTourField, TourEditTabs, type TourTab } from './tour-edit-tabs.js';
import { TourEditorPrincipalField } from './tour-create-fields.js';
import { useTourSave } from './tour-save.js';

type EditProps = {
  id: string;
  principalControl: MainserverPrincipalControlModel;
  principalField: ReactNode;
  principalLocked: boolean;
  canSave: boolean;
  canEditDraft: boolean;
  lifecyclePending: boolean;
  actions: (disabled?: boolean) => ReactNode;
  feedback: ReactNode;
  publicationStatus?: string;
  readOnly: ReactNode;
  onSaved: () => void;
  onDraftChange: (hasDraft: boolean) => void;
};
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

type EditFormProps = Omit<EditProps, 'id' | 'readOnly' | 'onSaved'> & {
  poiLabels: Map<string, string>;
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
  canEditDraft,
  onSaved,
  onDraftChange,
}: EditFormProps) {
  const { tour, contextBinding } = snapshot;
  const [stops, setStops] = useState(() => editableStops(tour));
  const markAudioChanged: () => void = () => save.markChanged();
  const audio = useTourAudio(tour, canEditDraft, markAudioChanged);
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

function TourSaveFeedback({
  error,
  saved,
  pt,
}: {
  error: ReturnType<typeof useTourSave>['error'];
  saved: boolean;
  pt: ReturnType<typeof usePluginTranslation>;
}) {
  return (
    <>
      {error ? <StudioErrorState>{pt(error)}</StudioErrorState> : null}
      {saved ? <p role="status">{pt('saved')}</p> : null}
    </>
  );
}

function EditForm(props: EditFormProps) {
  const { snapshot, saved, canEditDraft, activeTab, setActiveTab } = props;
  const { tour } = snapshot;
  const pt = usePluginTranslation('tours');
  const { audio, stops, setStops, save, lockedAudioStops, maySave } = useEditTourForm(props);
  const { busy, dirty, error, submit, markChanged, referenceSyncPending } = save;
  const disabled = busy || props.lifecyclePending;
  const submitDisabled = disabled || !maySave || error === 'editConflict';
  const fieldsDisabled = disabled || referenceSyncPending || !canEditDraft;
  return (
    <StudioDetailPageTemplate
      title={tour.name || pt('edit')}
      description={props.publicationStatus}
      actions={props.actions(dirty || busy)}
      primaryAction={
        <Button form="tour-edit-form" type="submit" disabled={submitDisabled || !dirty}>
          {pt('save')}
        </Button>
      }
    >
      {props.feedback}
      <TourEditorPrincipalField
        field={props.principalField}
        locked={props.principalLocked}
        draftOpen={dirty || audio.picker.open}
        busy={busy || referenceSyncPending}
      />
      <form
        id="tour-edit-form"
        className="space-y-5"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (submitDisabled) return;
          if (revealInvalidTourField(event.currentTarget, setActiveTab)) return;
          void submit(event);
        }}
      >
        <TourSaveFeedback error={error} saved={saved && !dirty} pt={pt} />
        {canEditDraft ? <TourAudioReferenceStatus editor={audio} /> : null}
        <fieldset disabled={fieldsDisabled}>
          <TourEditTabs
            tour={tour}
            disabled={fieldsDisabled}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            audio={audio}
            stops={stops}
            principal={props.principalControl.value}
            poiLabels={props.poiLabels}
            lockedAudioStops={lockedAudioStops}
            setStops={setStops}
            markChanged={markChanged}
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
  const [poiLabels] = useState(() => new Map<string, string>());
  return (
    <EditForm
      {...props}
      key={saved?.version ?? 0}
      snapshot={saved ? { ...initial, tour: saved.tour } : initial}
      saved={!!saved}
      activeTab={activeTab}
      poiLabels={poiLabels}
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
      <TourEditorPrincipalField field={props.principalField} locked={props.principalLocked} />
      {result ? (
        <StudioErrorState>{pt(result.error)}</StudioErrorState>
      ) : (
        <StudioLoadingState>{pt('loading')}</StudioLoadingState>
      )}
    </StudioDetailPageTemplate>
  );
}
