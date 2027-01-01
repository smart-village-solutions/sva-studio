import React from 'react';
import { StationList } from './list.js';
import { useParams } from '@tanstack/react-router';
import { usePluginTranslation, type PluginDefinition } from '@sva/plugin-sdk';
import { Button, StudioPageTitle, StudioSaveButton, StudioDetailTabs } from '@sva/studio-ui-react';
import { MapPage, Settings } from './network.js';
import { pluginMeasurementStations as descriptor } from './descriptor.js';
import { loadStation, type Station } from './station.js';
import { useStationEditor, type EditorProps, type EditorState } from './editor-state.js';
import { editorTabs } from './editor-panels.js';
const useText = () => usePluginTranslation('measurement-stations');
function EditorStatus({
  open,
  pt,
  canPublish,
  busy,
  dirty,
  apply,
  notice,
  retryMedia,
  retry,
  partial,
  failed,
}: EditorState) {
  return (
    <>
      {' '}
      {open ? (
        <div role="alert">
          {pt('unconfirmed')}{' '}
          {canPublish && (
            <Button type="button" disabled={busy || dirty} onClick={() => void apply(null)}>
              {pt('checkChange')}
            </Button>
          )}
        </div>
      ) : (
        notice && <p role={notice === 'checkFailed' ? 'alert' : 'status'}>{pt(notice)}</p>
      )}
      {retryMedia && (
        <div role="alert">
          {pt('referencePending')}{' '}
          <Button type="button" disabled={busy} onClick={() => void retry()}>
            {pt('retryPhoto')}
          </Button>
        </div>
      )}
      {partial && <p role="alert">{pt('partial')}</p>}
      {failed && <p role="alert">{pt(failed)}</p>}
    </>
  );
}
function Editor(props: EditorProps) {
  const editor = useStationEditor(props);
  const { pt, record, save, writable, dirty, busy, reset, feedback, open, tab, setTab } = editor;
  const tabs = editorTabs(editor);
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <StudioPageTitle>{record?.title ?? pt('actions.create')}</StudioPageTitle>
      <EditorStatus {...editor} />
      {writable ? (
        <div className="flex justify-end gap-2">
          {dirty && (
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => {
                if (window.confirm(pt('discard'))) reset();
              }}
            >
              {pt('cancel')}
            </Button>
          )}
          <StudioSaveButton
            type="submit"
            status={feedback.status}
            disabled={!dirty || busy || open}
            labels={{
              idle: pt(record ? 'actions.update' : 'actions.create'),
              saving: pt('actions.saving'),
              saved: pt('actions.saved'),
            }}
          />
        </div>
      ) : (
        <p role="status">{pt('readOnly')}</p>
      )}
      <StudioDetailTabs
        ariaLabel={pt('title')}
        mobileSelectLabel={pt('title')}
        tabs={tabs}
        value={tab}
        onValueChange={setTab}
        keepMounted
      />
    </form>
  );
}
function Detail() {
  const params = useParams({ strict: false }) as { id?: string; contentId?: string };
  const id = params.contentId ?? params.id;
  return <Load key={id} id={id} />;
}
function Load({ id }: { id?: string }) {
  const pt = useText();
  const [item, setItem] = React.useState<Station | null>();
  const [resume, setResume] = React.useState<{ initialTab?: string; notice?: string }>({});
  const [version, increment] = React.useReducer((n) => n + 1, 0);
  React.useEffect(() => {
    const controller = new AbortController();
    if (id)
      void loadStation(id, controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) setItem(result);
        })
        .catch(() => {
          if (!controller.signal.aborted) setItem(null);
        });
    return () => controller.abort();
  }, [id, version]);
  if (!id || item === null) return <p role="alert">{pt('error')}</p>;
  return item ? (
    <Editor
      key={version}
      initial={item}
      {...resume}
      reload={(initialTab, notice) => {
        setResume({ initialTab, notice });
        setItem(undefined);
        increment();
      }}
    />
  ) : (
    <p role="status">{pt('loading')}</p>
  );
}
export const pluginViewBindings = [
  { bindingKey: 'measurementStationsDetail', component: Detail },
  { bindingKey: 'measurementStationsEditor', component: () => <Editor /> },
  { bindingKey: 'measurementStationsList', component: StationList },
] as const;
export const pluginMeasurementStations: PluginDefinition = {
  ...descriptor,
  routes: descriptor.routes.map((route) => ({
    ...route,
    component: route.id === descriptor.settings?.routeId ? Settings : MapPage,
  })),
};
