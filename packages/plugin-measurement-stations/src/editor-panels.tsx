import React from 'react';
import { fetchIamContentHistory } from '@sva/plugin-sdk';
import {
  Button,
  Input,
  Textarea,
  StudioField,
  StudioDetailCard,
  StudioContentHistory,
} from '@sva/studio-ui-react';
import { StationLocation } from './location.js';
import { extraPanel, publicPreview } from './editorial.js';
import { type EditorState } from './editor-state.js';
import { bind } from './network.js';
import { ChooseDevice, Profile, Values } from './sensors.js';
import { contentType } from './descriptor.js';
function generalPanel({
  writable,
  busy,
  open,
  record,
  assignable,
  dirty,
  setPending,
  setForm,
  form,
  guard,
  feedback,
  pending,
  pt,
  current,
}: EditorState) {
  const disabled = !writable || busy || Boolean(open);
  return (
    <fieldset disabled={disabled} className="space-y-4">
      {!record && assignable && !dirty && (
        <ChooseDevice
          importing
          onPick={async (device, network) => {
            setPending({ id: device.id, label: device.label });
            setForm({
              ...form,
              network,
              name: device.label,
              latitude: device.latitude?.toString() ?? '',
              longitude: device.longitude?.toString() ?? '',
            });
            guard.markChanged();
            feedback.markDirty();
          }}
        />
      )}
      {pending && (
        <p role="status">
          {pending.label} · {pending.id} · {pt('after')}
        </p>
      )}
      {(['name', 'network', 'description'] as const).map((f) => {
        const props = {
          id: 'station-' + f,
          value: form[f],
          required: f !== 'description',
          readOnly: f === 'network' && Boolean(current || pending),
          maxLength: { description: 2000, name: 255, network: 128 }[f],
          onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
            setForm({ ...form, [f]: e.target.value });
            guard.markChanged();
            feedback.markDirty();
          },
        };
        return (
          <StudioField key={f} id={props.id} label={pt(f)} required={props.required}>
            {f === 'description' ? <Textarea {...props} /> : <Input {...props} />}
          </StudioField>
        );
      })}
      <StationLocation
        latitude={form.latitude}
        longitude={form.longitude}
        disabled={disabled}
        onChange={(point) => {
          setForm((old) => ({ ...old, ...point }));
          guard.markChanged();
          feedback.markDirty();
        }}
      />
    </fieldset>
  );
}
function assignmentError(state: EditorState['state'], pt: EditorState['pt']) {
  return <p role="alert">{pt(state.denied ? 'accessDenied' : 'sourceError')}</p>;
}
function sensorPanel({
  current,
  assignable,
  busy,
  dirty,
  open,
  refresh,
  refreshError,
  pt,
  record,
  state,
  reload,
  navigate,
}: EditorState) {
  return current ? (
    <div className="space-y-3">
      <p>
        {current.label} · {current.id}
      </p>
      {current.values.map((v) => (
        <p key={v.channel}>
          {v.channel} · {v.unit}
        </p>
      ))}
      {assignable && (
        <Button type="button" disabled={busy || dirty || open} onClick={() => void refresh()}>
          {pt('refresh')}
        </Button>
      )}
      {refreshError && <p role="alert">{pt('sourceError')}</p>}
    </div>
  ) : record && state.failed ? (
    assignmentError(state, pt)
  ) : record && state.data === undefined ? (
    pt('loading')
  ) : record && assignable && !dirty ? (
    <ChooseDevice
      importing={false}
      onPick={async (device, name) => {
        if (name !== record.payload.network) throw new Error('network_mismatch');
        await bind(record, device.id);
        if (reload) reload();
        else
          await navigate({
            to: '/admin/measurement-stations/$id',
            params: { id: record.id },
            replace: true,
          });
      }}
    />
  ) : (
    pt('unassigned')
  );
}
function publicationPanel(editor: EditorState) {
  const { current, pt, state, canPublish, open, busy, dirty, apply } = editor;
  if (state.failed) return assignmentError(state, pt);
  if (editor.record && state.data === undefined) return pt('loading');
  return (
    <div className="space-y-4">
      {publicPreview(editor)}
      {current && (
        <p>
          {pt(
            current.visible === null ? 'uncertain' : current.visible ? 'mapActive' : 'mapInactive'
          )}
        </p>
      )}
      {state.data?.lastExport ? (
        <p>
          {pt(state.data.lastExport.visible ? 'lastOn' : 'lastOff')} ·{' '}
          {new Date(state.data.lastExport.timestamp * 1000).toLocaleString()}
        </p>
      ) : (
        <p>{pt('unknown')}</p>
      )}
      {canPublish && current && current.visible !== null ? (
        <Button
          type="button"
          disabled={open || busy || dirty}
          onClick={() =>
            void apply({
              field: 'map',
              expected: current.visible === true,
              target: !current.visible,
            })
          }
        >
          {pt(current.visible ? 'hideStation' : 'showStation')}
        </Button>
      ) : (
        <p>{pt('locked')}</p>
      )}
    </div>
  );
}
export function editorTabs(editor: EditorState) {
  const { record, pt, current, canPublish, apply, open, busy, dirty, state } = editor;
  const panels: Record<string, React.ReactNode> = {
    general: generalPanel(editor),
    editorial: extraPanel(editor, 'editorial'),
    operations: extraPanel(editor, 'operations'),
    sensors: sensorPanel(editor),
    profile: current ? (
      <Profile
        item={current}
        apply={canPublish ? apply : undefined}
        disabled={open || busy || dirty}
      />
    ) : (
      pt('unassigned')
    ),
    values: state.data ? <Values record={state.data} /> : pt('noData'),
    publication: publicationPanel(editor),
  };
  const tabs = Object.entries(panels).map(([id, panel]) => ({
    id,
    label: pt(id),
    panel: <StudioDetailCard title={pt(id)}>{panel}</StudioDetailCard>,
  }));
  if (record)
    tabs.push({
      id: 'history',
      label: pt('historyTitle'),
      panel: (
        <StudioContentHistory
          contentId={record.id}
          contentType={contentType}
          loadHistory={(id, signal) => fetchIamContentHistory(id, { contentType, signal })}
          translate={pt}
          labels={{ error: pt('history.errors.load') }}
        />
      ),
    });
  return tabs;
}
