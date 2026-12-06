import { usePluginTranslation } from '@sva/plugin-sdk';
import { Button, Input, StudioField } from '@sva/studio-ui-react';
import { SsfV2Field as Field } from './admin.content-v2-field-control.js';
import type { SsfRuntimeEditorProps as Props } from './admin.content-v2-runtime-fields.js';
import { resolveRecordingRetentionHours } from './content-v2-recording.js';

export const RecordingRetentionStatus = (props: Props) => {
  const pt = usePluginTranslation('ssf');
  const settings = props.value.recording ?? {};
  const set = (key: string, next: unknown) =>
    props.onChange({ ...props.value, recording: { ...settings, [key]: next } });
  const defaultHours = resolveRecordingRetentionHours(props.inherited?.recording?.retentionHours);
  const currentOverride = props.inherited ? props.savedTenantRetention : settings.retentionHours;
  return (
    <>
      <p role="status">
        {pt('v2.recording.effectiveRetention')}: {currentOverride ?? defaultHours}
      </p>
      <p>
        {pt(
          props.inherited
            ? currentOverride == null
              ? 'v2.inherited'
              : 'v2.overridden'
            : 'v2.recording.installationDefault'
        )}
      </p>
      {props.inherited ? (
        <>
          {(currentOverride ?? null) !== (settings.retentionHours ?? null) && (
            <p>
              {pt('administration.retentionDraft')}: {settings.retentionHours ?? defaultHours}
            </p>
          )}
          <p>
            {pt('administration.retentionAfterReset')}: {defaultHours}
          </p>
          <Button
            type="button"
            variant="tertiary"
            className="max-w-full whitespace-normal text-start"
            disabled={props.disabled}
            onClick={() => set('retentionHours', null)}
          >
            {pt('v2.recording.resetRetention')}
          </Button>
        </>
      ) : null}
    </>
  );
};

export const RecordingRetentionInput = (props: Props) => {
  const pt = usePluginTranslation('ssf');
  const settings = props.value.recording ?? {};
  const set = (key: string, next: unknown) =>
    props.onChange({ ...props.value, recording: { ...settings, [key]: next } });
  return (
    <div data-ssf-field="recording.retentionHours">
      <StudioField
        id="ssf-v2-recording-retention"
        label={pt('v2.recording.retentionHours')}
        description={pt('v2.recording.retentionRange')}
        error={props.errors?.['recording.retentionHours']}
      >
        <Input
          id="ssf-v2-recording-retention"
          type="number"
          min={1}
          max={8760}
          step={1}
          aria-describedby={
            props.errors?.['recording.retentionHours']
              ? 'ssf-v2-recording-retention-description ssf-v2-recording-retention-error'
              : 'ssf-v2-recording-retention-description'
          }
          aria-invalid={props.errors?.['recording.retentionHours'] ? true : undefined}
          disabled={props.disabled}
          value={settings.retentionHours ?? ''}
          onChange={(event) =>
            set(
              'retentionHours',
              event.currentTarget.value === '' ? null : Number(event.currentTarget.value)
            )
          }
        />
      </StudioField>
    </div>
  );
};

export const RecordingEvidenceFields = (props: Props) => {
  const pt = usePluginTranslation('ssf');
  return (
    <fieldset className="min-w-0 space-y-3">
      <legend className="font-semibold">{pt('v2.recording.evidenceGroup')}</legend>
      <p className="text-sm text-muted-foreground">{pt('v2.recording.auditMinimum')}</p>
      <Field
        {...props}
        path={['recording', 'auditRetentionHours']}
        labelKey="v2.recording.auditRetentionHours"
        kind="number"
      />
      {!props.inherited && (
        <Field
          {...props}
          path={['recording', 'timestampAuthorityUrl']}
          labelKey="v2.recording.timestampAuthorityUrl"
          hint="timestamp"
          kind="url"
        />
      )}
    </fieldset>
  );
};
