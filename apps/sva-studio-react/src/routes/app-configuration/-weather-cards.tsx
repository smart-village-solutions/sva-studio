import React from 'react';
import {
  Badge,
  Button,
  Input,
  StudioConfirmDialog,
  StudioField,
  StudioNotice,
  StudioStatusBadge,
} from '@sva/studio-ui-react';
import { appConfigurationRegister } from '@sva/sva-mainserver/app-configuration';
import type { AppConfigurationFields } from '@sva/sva-mainserver';
import { text } from './-module-page';
import { effectHelp, FormCard, SwitchRow, type Effect } from './-module-fields';
import type { Draft, Errors, SecretDraft } from './-weather-draft';

/** Apps before 4.0.2 always show warnings; only full effect has the "no warnings" default. */
const alertsHelp = (value: boolean | undefined, effect: Effect) =>
  effectHelp(
    effect,
    appConfigurationRegister.weatherAlerts.minAppVersion,
    value === undefined
      ? [
          text('weather.alerts.notSet'),
          { appDefault: text('weather.alerts.notSetDefault') },
          text('weather.alerts.notSetAction'),
        ]
      : [text('weather.alerts.help'), { appDefault: text('weather.alerts.helpOff') }]
  );

export function AlertsCard({
  value,
  field,
  effect,
  editable,
  difference,
  onChange,
}: {
  value: boolean | undefined;
  field: AppConfigurationFields['weatherAlerts'];
  effect: Effect;
  editable: boolean;
  difference: React.ReactNode;
  onChange: (value: boolean) => void;
}) {
  return (
    <FormCard title={text('weather.alerts.tab')} description={text('weather.alerts.description')}>
      <SwitchRow
        label={text('weather.alerts.label')}
        help={alertsHelp(value, effect)}
        value={value}
        stored={field}
        editable={editable}
        difference={difference}
        onChange={onChange}
      />
    </FormCard>
  );
}

export function WaterCard({
  draft,
  fields,
  effect,
  urlEditable,
  secretEditable,
  urlCleared,
  errors,
  urlDifference,
  secretDifference,
  onChange,
}: {
  draft: Draft;
  fields: AppConfigurationFields;
  effect: Effect;
  urlEditable: boolean;
  secretEditable: boolean;
  urlCleared: boolean;
  errors: Errors;
  urlDifference: React.ReactNode;
  secretDifference: React.ReactNode;
  onChange: (next: Partial<Draft>) => void;
}) {
  const id = React.useId();
  const urlError = errors.waterTemperatureUrl;
  return (
    <FormCard title={text('weather.water.tab')} description={text('weather.water.description')}>
      <StudioField
        id={`${id}-url`}
        label={text('weather.water.url')}
        description={
          fields.waterTemperatureUrl?.state === 'unsupported'
            ? text('unsupportedHelp')
            : effectHelp(effect, appConfigurationRegister.waterTemperatureUrl.minAppVersion, [
                text('weather.water.urlHelp'),
              ])
        }
        error={urlError}
      >
        <Input
          id={`${id}-url`}
          type="url"
          inputMode="url"
          value={draft.url}
          disabled={!urlEditable}
          aria-invalid={urlError ? true : undefined}
          aria-describedby={`${id}-url-description${urlError ? ` ${id}-url-error` : ''}`}
          onChange={(event) => onChange({ url: event.target.value })}
        />
      </StudioField>
      {urlDifference}
      <SecretField
        draft={draft.secret}
        state={fields.waterTemperatureSecret?.state}
        editable={secretEditable}
        urlCleared={urlCleared}
        error={errors.waterTemperatureSecret}
        onChange={(secret) => onChange({ secret })}
      />
      {secretDifference}
      <StudioNotice tone="warning" title={text('weather.water.notSecretTitle')}>
        {text('weather.water.notSecretText')}
      </StudioNotice>
    </FormCard>
  );
}

type SecretMode = SecretDraft['mode'];

function SecretBadge({ state, mode }: { state: string | undefined; mode: SecretMode }) {
  if (state === 'unsupported') return <Badge variant="secondary">{text('unsupported')}</Badge>;
  if (mode === 'remove') return <Badge variant="secondary">{text('weather.water.secretRemoving')}</Badge>;
  if (state !== 'set') return <Badge variant="secondary">{text('weather.water.secretMissing')}</Badge>;
  if (mode === 'replace')
    return <Badge variant="secondary">{text('weather.water.secretReplacing')}</Badge>;
  return <StudioStatusBadge tone="success">{text('weather.water.secretSet')}</StudioStatusBadge>;
}

function SecretActions({
  mode,
  set,
  onReplace,
  onRemove,
  onKeep,
}: {
  mode: SecretMode;
  set: boolean;
  onReplace: () => void;
  onRemove: () => void;
  onKeep: () => void;
}) {
  if (mode !== 'keep')
    return (
      <Button type="button" variant="secondary" onClick={onKeep}>
        {text(mode === 'replace' ? 'weather.water.cancelReplace' : 'weather.water.cancelRemove')}
      </Button>
    );
  return (
    <>
      <Button type="button" variant="secondary" onClick={onReplace}>
        {text(set ? 'weather.water.replace' : 'weather.water.add')}
      </Button>
      {set && (
        <Button type="button" variant="tertiary" onClick={onRemove}>
          {text('weather.water.remove')}
        </Button>
      )}
    </>
  );
}

function NewSecretInput({
  id,
  value,
  error,
  onChange,
}: {
  id: string;
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
}) {
  const [visible, setVisible] = React.useState(false);
  return (
    <StudioField id={`${id}-new`} label={text('weather.water.newSecret')} error={error}>
      <div className="flex gap-2">
        <Input
          id={`${id}-new`}
          type={visible ? 'text' : 'password'}
          autoComplete="new-password"
          spellCheck={false}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-help${error ? ` ${id}-new-error` : ''}`}
          onChange={(event) => onChange(event.target.value)}
        />
        <Button
          type="button"
          variant="tertiary"
          aria-controls={`${id}-new`}
          aria-pressed={visible}
          onClick={() => setVisible((shown) => !shown)}
        >
          {text(visible ? 'weather.water.hide' : 'weather.water.show')}
        </Button>
      </div>
    </StudioField>
  );
}

function SecretField({
  draft,
  state,
  editable,
  urlCleared,
  error,
  onChange,
}: {
  draft: SecretDraft;
  state: string | undefined;
  editable: boolean;
  /** The address is cleared: a stored key goes with it, and no new key can be entered. */
  urlCleared: boolean;
  error: string | undefined;
  onChange: (secret: SecretDraft) => void;
}) {
  const id = React.useId();
  const [confirmRemove, setConfirmRemove] = React.useState(false);
  const mode = urlCleared ? (state === 'set' ? 'remove' : 'keep') : draft.mode;
  return (
    <div
      role="group"
      aria-labelledby={`${id}-label`}
      aria-describedby={
        error && mode !== 'replace' ? `${id}-help ${id}-error` : `${id}-help`
      }
      className="space-y-2"
    >
      <p id={`${id}-label`} className="text-sm font-medium">
        {text('weather.water.secret')}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <SecretBadge state={state} mode={mode} />
        {editable && !urlCleared && (
          <SecretActions
            mode={mode}
            set={state === 'set'}
            onReplace={() => onChange({ mode: 'replace', value: '' })}
            onRemove={() => setConfirmRemove(true)}
            onKeep={() => onChange({ mode: 'keep' })}
          />
        )}
      </div>
      {mode === 'replace' && draft.mode === 'replace' && (
        <NewSecretInput
          id={id}
          value={draft.value}
          error={error}
          onChange={(value) => onChange({ mode: 'replace', value })}
        />
      )}
      <p id={`${id}-help`} className="text-xs text-muted-foreground">
        {state === 'unsupported' ? text('unsupportedHelp') : text('weather.water.secretHelp')}
      </p>
      {error && mode !== 'replace' && (
        <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      <StudioConfirmDialog
        open={confirmRemove}
        title={text('weather.water.removeTitle')}
        description={text('weather.water.removeText')}
        confirmLabel={text('weather.water.remove')}
        cancelLabel={text('weather.water.removeCancel')}
        onConfirm={() => {
          setConfirmRemove(false);
          onChange({ mode: 'remove' });
        }}
        onCancel={() => setConfirmRemove(false)}
      />
    </div>
  );
}
