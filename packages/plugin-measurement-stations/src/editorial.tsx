import React from 'react';
import { Button, Input, Textarea, StudioField, Select } from '@sva/studio-ui-react';
import { StationPhoto } from './station-photo.js';
import type { EditorState } from './editor-state.js';
import { site, toPublicSite } from './measurements.js';
const groups = {
  editorial: ['usage', 'vegetation', 'guidance'],
  operations: ['operation', 'sensor', 'installation', 'maintenance'],
} as const;
export function extraPanel(editor: EditorState, group: keyof typeof groups) {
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
          }));
          guard.markChanged();
          feedback.markDirty();
        };
        const id = 'station-' + field;
        const label = pt(field);
        return fieldControl({ field, id, label, form, pt, update });
      })}
      {group === 'editorial' && <StationPhoto editor={editor} />}
    </fieldset>
  );
}
function fieldControl({
  field,
  id,
  label,
  form,
  pt,
  update,
}: Pick<EditorState, 'pt' | 'form'> & {
  field: (typeof groups)[keyof typeof groups][number];
  id: string;
  label: string;
  update: (value: string) => void;
}) {
  const props = {
    id,
    value: form[field],
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
    ) => update(event.target.value),
  };
  return (
    <StudioField key={field} id={id} label={label}>
      {field === 'usage' || field === 'operation' ? (
        <Select {...props}>
          {site.shape[field].unwrap().options.map((v) => (
            <option key={v} value={v}>
              {pt(v || 'none')}
            </option>
          ))}
        </Select>
      ) : field === 'vegetation' || field === 'sensor' ? (
        <Input
          {...props}

          maxLength={250}
        />
      ) : (
        <Textarea {...props} maxLength={site.shape[field].unwrap().maxLength ?? undefined} />
      )}
    </StudioField>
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
export function publicPreview({
  record,
  current,
  pt,
  open,
  busy,
  dirty,
  apply,
  canPublish,
}: EditorState) {
  if (!canPublish || !record || !current) return null;
  if (!current.editorial) return <p>{pt('refreshFirst')}</p>;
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
              {expected[k] !== '' ? expected[k] : pt('none')} →{' '}
              {target[k] !== '' ? target[k] : pt('none')}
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
}
