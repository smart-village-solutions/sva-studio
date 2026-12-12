import React from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  Button,
  StudioConfirmDialog,
  StudioDetailTabs,
  StudioNotice,
  useStudioEditorLeaveGuard,
} from '@sva/studio-ui-react';
import type {
  AppConfigurationDocument,
  AppConfigurationFieldError,
  AppConfigurationFields,
  AppConfigurationSave,
  AppVersionRange,
} from '@sva/sva-mainserver';
import { saveAppConfiguration } from '../../lib/app-configuration-sync-api';
import {
  isNewest,
  rangeLabel,
  rangeScope,
  text,
  VariantDifference,
  type ReadySelection,
} from './-module-page';
import { ConflictCard, failureText, SaveBar } from './-module-save';
import { AlertsCard, WaterCard } from './-weather-cards';
import {
  changesOf,
  conflictRowsOf,
  displayOf,
  draftErrors,
  initialDraft,
  isUrlCleared,
  saveStatus,
  tabOf,
  weatherFieldEffect,
  type Draft,
  type Field,
  type Review,
  type Tab,
} from './-weather-draft';

export { weatherFieldEffect } from './-weather-draft';

type Others = { range: AppVersionRange; fields: AppConfigurationFields }[];
type Document = AppConfigurationDocument & { fields: AppConfigurationFields };
type Feedback = { kind: 'saved'; range: AppVersionRange; older: boolean } | { kind: 'error'; message: string };
type Version = ReadySelection & { selected: AppVersionRange };

/** Save, conflict and feedback state of the weather form. */
function useWeatherSave({
  document,
  version,
  onSaved,
  onTab,
}: {
  document: Document;
  version: Version;
  onSaved: (document: AppConfigurationDocument) => void;
  onTab: (tab: Tab) => void;
}) {
  const save = useServerFn(saveAppConfiguration);
  const [baseline, setBaseline] = React.useState(document);
  const fields = baseline.fields ?? {};
  const initial = initialDraft(fields);
  const [draft, setDraft] = React.useState(initial);
  const [review, setReview] = React.useState<Review>();
  const [choices, setChoices] = React.useState<AppConfigurationSave['choices']>();
  const [serverErrors, setServerErrors] = React.useState<AppConfigurationFieldError[]>([]);
  const [feedback, setFeedback] = React.useState<Feedback>();
  const [busy, setBusy] = React.useState(false);

  const clear = () => {
    setReview(undefined);
    setChoices(undefined);
    setServerErrors([]);
    setFeedback(undefined);
  };
  const changes = changesOf(draft, initial, fields);

  const apply = (result: Awaited<ReturnType<typeof save>>) => {
    // Refused before any write: say so instead of the unconfirmed text.
    if (!result.ok && result.error === 'denied') {
      setFeedback({ kind: 'error', message: text('common.saveDenied') });
      return;
    }
    if (!result.ok) throw new Error('unconfirmed');
    const data = result.data;
    if (data.status === 'saved') {
      const savedFields = data.document.fields ?? {};
      setBaseline({ ...data.document, fields: savedFields });
      setDraft(initialDraft(savedFields));
      clear();
      onSaved(data.document);
      setFeedback({ kind: 'saved', range: version.selected, older: !isNewest(version) });
      return;
    }
    if (data.status === 'review') {
      setReview({ document: data.document, conflicts: data.conflicts as Field[] });
      setChoices(undefined);
      return;
    }
    if (data.status === 'invalid') {
      setServerErrors(data.errors);
      const first = data.errors[0]?.field as Field | undefined;
      if (first && tabOf[first]) onTab(tabOf[first]);
    }
    setFeedback({ kind: 'error', message: failureText(data) });
  };

  const submit = async () => {
    setBusy(true);
    setFeedback(undefined);
    try {
      apply(
        await save({
          data: {
            id: baseline.id,
            baselineRevision: baseline.revision,
            baseline: fields,
            changes,
            reviewedRevision: review?.document.revision,
            choices,
          },
        })
      );
    } catch {
      setFeedback({ kind: 'error', message: text('unconfirmed') });
    } finally {
      setBusy(false);
    }
  };

  return {
    fields,
    initial,
    draft,
    changes,
    review,
    choices,
    serverErrors,
    feedback,
    busy,
    submit,
    // A different choice can make the combination valid again, so the server's verdict no longer holds.
    choose: (field: string, value: 'studio' | 'mainserver' | undefined) => {
      setChoices((previous) => ({ ...previous, [field]: value }));
      setServerErrors([]);
    },
    // A change keeps the conflict review and its choices: the next save answers with the conflicts
    // that are still open.
    change: (next: Partial<Draft>) => {
      setDraft((previous) => {
        const merged = { ...previous, ...next };
        // A cleared address takes the key with it; a typed new key is dropped (weather, decision 16).
        return isUrlCleared(merged, initial) ? { ...merged, secret: { mode: 'keep' } } : merged;
      });
      setServerErrors([]);
      setFeedback(undefined);
    },
    reset: () => {
      setDraft(initial);
      clear();
    },
  };
}

function SaveFeedback({ feedback }: { feedback: Feedback | undefined }) {
  if (feedback?.kind === 'saved')
    return (
      <StudioNotice
        tone="success"
        role="status"
        title={text('versions.savedFor', { range: rangeLabel(feedback.range) })}
      >
        {feedback.older ? text('versions.newestUnchanged') : undefined}
      </StudioNotice>
    );
  if (feedback?.kind === 'error')
    return (
      <StudioNotice tone="error" role="alert" title={text('common.notSaved')}>
        {feedback.message}
      </StudioNotice>
    );
  return null;
}

const saveAction = ({
  editable,
  review,
  pending,
  invalid,
  ready,
  busy,
}: {
  editable: boolean;
  review: boolean;
  pending: boolean;
  invalid: boolean;
  ready: boolean;
  busy: boolean;
}) => {
  if (!editable) return undefined;
  // While saving, the button stays focusable (aria-disabled), so keyboard focus is not lost.
  if (review)
    return (
      <Button
        type="submit"
        className="w-full sm:w-[220px]"
        disabled={pending || invalid}
        aria-disabled={busy || undefined}
      >
        {text('common.confirmSync')}
      </Button>
    );
  if (!ready) return undefined;
  return (
    <Button type="submit" className="w-full sm:w-[220px]" aria-disabled={busy || undefined}>
      {text('common.saveSettings')}
    </Button>
  );
};

const editableFor = (editable: boolean, effect: string, field: { state: string } | undefined) =>
  editable && effect !== 'none' && field?.state !== 'unsupported';

export function WeatherForm({
  document,
  version,
  canWrite,
  others,
  reportDirty,
  onSaved,
}: {
  document: Document;
  version: Version;
  canWrite: boolean;
  others: Others;
  reportDirty: (dirty: boolean) => void;
  onSaved: (document: AppConfigurationDocument) => void;
}) {
  const [tab, setTab] = React.useState<Tab>('alerts');
  const [confirmOlder, setConfirmOlder] = React.useState(false);
  const state = useWeatherSave({ document, version, onSaved, onTab: setTab });
  const { fields, initial, draft, changes, choices } = state;

  const { selected } = version;
  const editable = canWrite && version.editable;
  const alertsEffect = weatherFieldEffect(selected, 'weatherAlerts');
  const waterEffect = weatherFieldEffect(selected, 'waterTemperatureUrl');

  const dirty = Object.keys(changes).length > 0 || draft.secret.mode !== 'keep';
  // With every change undone, a pending review has nothing left to confirm.
  const review = dirty ? state.review : undefined;
  React.useLayoutEffect(() => reportDirty(dirty), [dirty, reportDirty]);
  React.useEffect(() => () => reportDirty(false), [reportDirty]);
  useStudioEditorLeaveGuard({ enabled: true, hasUnsavedChanges: dirty, onDiscard: state.reset });

  const errors = draftErrors(draft, initial, fields, state.serverErrors);
  const invalid = Object.keys(errors).length > 0;
  const pending = !!review?.conflicts.some((field) => !choices?.[field]);

  // After saving, the save button is gone; focus that fell back to the page goes to the result.
  const statusRef = React.useRef<HTMLParagraphElement>(null);
  React.useEffect(() => {
    if (state.feedback?.kind === 'saved' && globalThis.document.activeElement === globalThis.document.body)
      statusRef.current?.focus();
  }, [state.feedback]);

  const requestSave = () => {
    if (state.busy || !dirty || invalid || !editable || pending) return;
    if (isNewest(version)) void state.submit();
    else setConfirmOlder(true);
  };
  const differ = (field: Field, label: string) => (
    <VariantDifference
      field={field}
      label={label}
      selected={selected}
      current={fields}
      others={others}
      display={(value) => displayOf[field](value as never)}
    />
  );
  const waterChanged = 'waterTemperatureUrl' in changes || draft.secret.mode !== 'keep';
  const waterError = !!(errors.waterTemperatureUrl || errors.waterTemperatureSecret);
  // Inputs are locked while saving: the answer replaces the form (weather, decision 32).
  const lock = (content: React.ReactNode) => (
    <fieldset disabled={state.busy} className="m-0 min-w-0 border-0 p-0">
      {content}
    </fieldset>
  );

  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        requestSave();
      }}
    >
      <StudioDetailTabs<Tab>
        ariaLabel={text('weather.areas')}
        mobileSelectLabel={text('weather.areas')}
        value={tab}
        onValueChange={setTab}
        keepMounted="all"
        tabs={[
          {
            id: 'alerts',
            label: text('weather.alerts.tab'),
            icon: 'alert',
            title: null,
            hasChanges: 'weatherAlerts' in changes,
            changeLabel: text('common.tabChanged'),
            panel: lock(
              <AlertsCard
                value={draft.alerts}
                field={fields.weatherAlerts}
                effect={alertsEffect}
                editable={editableFor(editable, alertsEffect, fields.weatherAlerts)}
                difference={differ('weatherAlerts', text('weather.alerts.label'))}
                onChange={(alerts) => state.change({ alerts })}
              />
            ),
          },
          {
            id: 'water',
            label: text('weather.water.tab'),
            icon: 'temperature',
            title: null,
            hasChanges: waterChanged || waterError,
            changeLabel: text(waterError ? 'common.tabError' : 'common.tabChanged'),
            panel: lock(
              <WaterCard
                draft={draft}
                fields={fields}
                effect={waterEffect}
                urlEditable={editableFor(editable, waterEffect, fields.waterTemperatureUrl)}
                secretEditable={editableFor(editable, waterEffect, fields.waterTemperatureSecret)}
                urlCleared={isUrlCleared(draft, initial)}
                errors={errors}
                urlDifference={differ('waterTemperatureUrl', text('weather.water.url'))}
                secretDifference={differ('waterTemperatureSecret', text('weather.water.secretName'))}
                onChange={state.change}
              />
            ),
          },
        ]}
      />
      {review &&
        lock(
          <ConflictCard
            title={text('weather.conflictTitle')}
            rows={conflictRowsOf(review, fields, changes)}
            choices={choices}
            choose={state.choose}
          />
        )}
      {canWrite && (
        <SaveBar
          status={saveStatus({
            busy: state.busy,
            review: !!review,
            conflicts: review?.conflicts.length ?? 0,
            editable,
            dirty,
            invalid,
          })}
          action={saveAction({
            editable,
            review: !!review,
            pending,
            invalid,
            ready: dirty && !invalid,
            busy: state.busy,
          })}
          notice={<SaveFeedback feedback={state.feedback} />}
          statusRef={statusRef}
        />
      )}
      <StudioConfirmDialog
        open={confirmOlder}
        title={text('versions.confirmTitle')}
        description={text('versions.confirmText', { scope: rangeScope(selected) })}
        confirmLabel={text('versions.confirmSave')}
        cancelLabel={text('versions.cancel')}
        confirmVariant="primary"
        onConfirm={() => {
          setConfirmOlder(false);
          void state.submit();
        }}
        onCancel={() => setConfirmOlder(false)}
      />
    </form>
  );
}
