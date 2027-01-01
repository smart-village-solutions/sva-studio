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
import { MediaReferenceField, Select } from '@sva/studio-ui-react';
import { toPublicSite, site } from './measurements.js';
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
  return (
    <fieldset disabled={!writable || busy || open} className="space-y-4">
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
      {(['name', 'network', 'latitude', 'longitude', 'description'] as const).map((f) => {
        const props = {
          id: 'station-' + f,
          value: form[f],
          required: ['name', 'network', 'latitude', 'longitude'].includes(f),
          readOnly: f === 'network' && Boolean(current || pending),
          maxLength: f === 'description' ? 2000 : f === 'name' ? 255 : 128,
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
        disabled={!writable || busy || Boolean(open)}
        onChange={(point) => {
          setForm((old) => ({ ...old, ...point }));
          guard.markChanged();
          feedback.markDirty();
        }}
      />
    </fieldset>
  );
}
const groups = {
  editorial: ['usage', 'vegetation', 'guidance', 'photo', 'photoAlt'],
  operations: ['operation', 'sensor', 'installation', 'maintenance'],
} as const;
function extraPanel(editor: EditorState, group: keyof typeof groups) {
  const { form, pt, writable, busy, open, guard, feedback, setForm } = editor;
  return (
    <fieldset className="space-y-4" disabled={!writable || busy || open}>
      <p className="text-sm text-muted-foreground">
        {pt(group === 'editorial' ? 'publicHint' : 'privateHint')}
      </p>
      {groups[group].map((field) => {
        const update = (value: string) => {
          setForm((previous) => ({
            ...previous,
            [field]: value,
            ...(field === 'photo' && !value ? { photoAlt: '' } : {}),
          }));
          guard.markChanged();
          feedback.markDirty();
        };
        const id = 'station-' + field;
        const label = pt(field);
        if (field === 'photo')
          return (
            <MediaReferenceField
              key={field}
              id={id}
              label={label}
              value={form.photo}
              options={site.shape.photo
                .unwrap()
                .options.filter(Boolean)
                .map((assetId) => ({ assetId, label: pt(assetId) }))}
              placeholder={pt('none')}
              onChange={(id) => update(id ?? '')}
            />
          );
        if (field === 'photoAlt' && !form.photo) return null;
        const props = {
          id,
          value: form[field],
          onChange: (
            event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
          ) => update(event.target.value),
        };
        return (
          <StudioField key={field} id={id} label={label} required={field === 'photoAlt'}>
            {field === 'usage' || field === 'operation' ? (
              <Select {...props}>
                {site.shape[field].unwrap().options.map((v) => (
                  <option key={v} value={v}>
                    {pt(v || 'none')}
                  </option>
                ))}
              </Select>
            ) : field === 'vegetation' || field === 'sensor' || field === 'photoAlt' ? (
              <Input
                {...props}
                required={field === 'photoAlt'}
                maxLength={field === 'photoAlt' ? 180 : 250}
              />
            ) : (
              <Textarea {...props} maxLength={site.shape[field].unwrap().maxLength ?? undefined} />
            )}
          </StudioField>
        );
      })}
    </fieldset>
  );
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
    <p role="alert">{pt('sourceError')}</p>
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
const publicLabels = {
  Anzeigename: 'name',
  latitude: 'latitude',
  longitude: 'longitude',
  Beschreibung: 'description',
  Nutzungsart: 'usage',
  Vegetation: 'vegetation',
  Messhinweis: 'guidance',
  Standortbild: 'photo',
  Bildtext: 'photoAlt',
} as const;
function publicationPanel({
  record,
  current,
  pt,
  state,
  canPublish,
  open,
  busy,
  dirty,
  apply,
}: EditorState) {
  return (
    <div className="space-y-4">
      {canPublish &&
        record &&
        current &&
        (current.editorial ? (
          (() => {
            const expected = current.editorial;
            const target = toPublicSite(record.title, record.payload);
            const changed = (Object.keys(target) as (keyof typeof target)[]).filter(
              (key) => target[key] !== expected[key]
            );
            if (dirty) return <p>{pt('saveFirst')}</p>;
            if (!changed.length) return <p>{pt('inSync')}</p>;
            return (
              <section className="space-y-3">
                <h3 className="font-semibold">{pt('preview')}</h3>
                <dl>
                  {changed.map((k) => (
                    <div key={k} className="break-words">
                      <dt className="font-medium">{pt(publicLabels[k])}</dt>
                      <dd>
                        {expected[k] || expected[k] === 0 ? expected[k] : pt('none')} →{' '}
                        {target[k] || target[k] === 0 ? target[k] : pt('none')}
                      </dd>
                    </div>
                  ))}
                </dl>
                <Button
                  type="button"
                  disabled={busy || open}
                  onClick={() => void apply({ field: 'editorial', expected, target })}
                >
                  {pt('applyEditorial')}
                </Button>
              </section>
            );
          })()
        ) : (
          <p>{pt('refreshFirst')}</p>
        ))}
      {current && (
        <p>
          {pt(current.visible === null ? 'uncertain' : current.visible ? 'active' : 'inactive')}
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
