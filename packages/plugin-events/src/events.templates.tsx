import { useState } from 'react';
import { writeEventTemplate, readEventTemplates } from './events.api.js';
import {
  Button,
  Input,
  Select,
  StudioField,
  createManualContentMediaUsage,
  type ContentMediaUsage,
} from '@sva/studio-ui-react';
import {
  createDefaultEventsDetailFormValues,
  createDefaultDate,
  type EventsDetailFormValues,
} from './events.detail-form.js';
import type { EventsDetailPageViewProps } from './events.detail-page-view.js';

export function templateDraft(
  values: EventsDetailFormValues,
  usages: readonly ContentMediaUsage[]
) {
  const {
    description,
    dates,
    addresses,
    contacts,
    urls,
    organizer,
    priceInformations,
    registrationRequired,
    maximumAttendees,
  } = values.content;
  return structuredClone({
    title: values.title,
    categories: values.basis.categories,
    pointOfInterestId: values.basis.pointOfInterestId,
    description,
    dates: (dates ?? []).map(({ timeStart, timeEnd }) => ({ timeStart, timeEnd })),
    addresses,
    contacts,
    urls,
    organizer,
    priceInformations,
    registrationRequired,
    maximumAttendees,
    media: usages.map(({ assetId, persistentUrl, altText, caption, credit, license, role }) => ({
      assetId,
      persistentUrl,
      altText,
      caption,
      credit,
      license,
      role,
    })),
  });
}
type Template = { id: string; name: string; draft: ReturnType<typeof templateDraft> };
type Library = { organizationId: string; data: readonly Template[] };

export function applyTemplate(template: Template['draft']) {
  const values = createDefaultEventsDetailFormValues();
  const { title, categories, pointOfInterestId, media, dates, ...content } =
    structuredClone(template);
  return {
    values: {
      ...values,
      title,
      basis: { ...values.basis, categories, pointOfInterestId },
      content: {
        ...values.content,
        ...content,
        dates: dates.map((times) => ({ ...createDefaultDate(), ...times })),
      },
    },
    usages: media.map((entry, sortOrder) => ({
      ...createManualContentMediaUsage({ sortOrder }),
      ...entry,
    })),
  };
}

function templateError(error: unknown) {
  return error instanceof Error && 'code' in error && error.code === 'duplicate_name'
    ? 'templates.duplicate'
    : 'templates.error';
}

function useEventTemplates({ methods, media, pt }: EventsDetailPageViewProps) {
  const [library, setLibrary] = useState<Library>();
  const [selected, setSelected] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const template = library?.data.find((item) => item.id === selected);
  const choose = (id: string) => {
    setSelected(id);
    setName(library?.data.find((item) => item.id === id)?.name ?? '');
    setMessage('');
  };
  async function run(method: 'GET' | 'POST' | 'PATCH' | 'DELETE') {
    if (busy) return;
    if (method === 'DELETE' && !window.confirm(pt('templates.confirmDelete'))) return;
    if (
      (method === 'POST' || method === 'PATCH') &&
      media.mediaUsages.some((item) => item.localDraft)
    ) {
      setMessage(pt('templates.upload'));
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      if (method !== 'GET') {
        const { data } = await writeEventTemplate(method, {
          organizationId: library?.organizationId,
          id: method === 'POST' ? undefined : selected,
          name: name.trim(),
          draft:
            method === 'DELETE' ? undefined : templateDraft(methods.getValues(), media.mediaUsages),
        });
        setSelected(method === 'DELETE' ? '' : data.id);
        if (method === 'DELETE') setName('');
        setMessage(pt(method === 'DELETE' ? 'templates.deleted' : 'templates.saved'));
      }
      setLibrary(await readEventTemplates<Template>());
    } catch (error) {
      setMessage(pt(templateError(error)));
    } finally {
      setBusy(false);
    }
  }
  return { library, template, selected, name, setName, busy, message, setMessage, choose, run };
}

function applySelectedDraft(
  { methods, media, pt }: EventsDetailPageViewProps,
  template: Template,
  setMessage: (text: string) => void
) {
  if (
    (methods.formState.isDirty || media.mediaUsages.length) &&
    !window.confirm(pt('templates.confirmApply'))
  )
    return;
  const { values, usages } = applyTemplate(template.draft);
  methods.reset(values, { keepDefaultValues: true });
  media.setMediaUsages(usages);
  media.setRequiresReferenceSync(usages.some((item) => item.assetId));
  setMessage(pt('templates.applied'));
}

export function EventTemplates(props: EventsDetailPageViewProps) {
  const { mode, pt, accessCapabilities } = props;
  const { library, template, selected, name, setName, busy, message, setMessage, choose, run } =
    useEventTemplates(props);
  const actionProps = { type: 'button', variant: 'secondary', disabled: !name.trim() } as const;
  return (
    <details
      className="mb-4"
      onToggle={(event) => {
        if (event.currentTarget.open && !library) void run('GET');
      }}
    >
      <summary>{pt('templates.title')}</summary>
      <fieldset disabled={busy} className="space-y-3 py-3">
        {library ? (
          <>
            <StudioField id="event-template" label={pt('templates.selection')}>
              <Select
                id="event-template"
                value={selected}
                onChange={(event) => choose(event.target.value)}
              >
                <option value="">{pt('templates.new')}</option>
                {library.data.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </Select>
            </StudioField>
            {template && mode === 'create' && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => applySelectedDraft(props, template, setMessage)}
              >
                {pt('templates.apply')}
              </Button>
            )}
            <StudioField id="event-template-name" label={pt('templates.name')}>
              <Input
                id="event-template-name"
                maxLength={120}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </StudioField>
            <div className="flex flex-wrap gap-2">
              <Button {...actionProps} onClick={() => void run('POST')}>
                {pt('templates.save')}
              </Button>
              {template && accessCapabilities.canUpdate && (
                <Button
                  {...actionProps}
                  onClick={() => {
                    if (window.confirm(pt('templates.confirmUpdate'))) void run('PATCH');
                  }}
                >
                  {pt('templates.update')}
                </Button>
              )}
              {template && accessCapabilities.canDelete && (
                <Button type="button" variant="secondary" onClick={() => void run('DELETE')}>
                  {pt('templates.delete')}
                </Button>
              )}
            </div>
          </>
        ) : (
          <Button type="button" variant="secondary" onClick={() => void run('GET')}>
            {pt('templates.load')}
          </Button>
        )}
      </fieldset>
      <p role="status">{busy ? pt('templates.busy') : message}</p>
    </details>
  );
}
