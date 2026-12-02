/** Existing recording policy settings and retention controls. */
import { usePluginTranslation } from '@sva/plugin-sdk';
import { Button, Checkbox, Input, Select, StudioField, StudioSection } from '@sva/studio-ui-react';
import { SsfV2Field as Field } from './admin.content-v2-field-control.js';
import { RecordingWording } from './admin.content-v2-recording-wording.js';
import { resolveRecordingRetentionHours } from './content-v2-recording.js';
import type { SsfRuntimeEditorProps as Props } from './admin.content-v2-runtime-fields.js';
const RecordingRetentionStatus = (props: Props) => {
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

function RecordingAccessLinks({
  access,
  canFollowLinks,
}: {
  access: NonNullable<Props['recordingAccess']>;
  canFollowLinks: boolean;
}) {
  const pt = usePluginTranslation('ssf');
  return (
    <StudioSection
      className="self-start rounded-lg border border-border-subtle bg-card p-4 sm:p-6"
      title={pt('administration.recordingAccess')}
    >
      {canFollowLinks ? (
        <div className="flex flex-wrap gap-2">
          {access.keys && (
            <Button asChild variant="secondary">
              <a href="/plugins/ssf/organisation-keys">
                {pt('administration.pages.organisation-keys')}
              </a>
            </Button>
          )}
          {access.transfer && (
            <Button asChild variant="secondary">
              <a href="/plugins/ssf/access-transfers">
                {pt('administration.pages.access-transfers')}
              </a>
            </Button>
          )}
        </div>
      ) : (
        <p>{pt('administration.finishEditing')}</p>
      )}
    </StudioSection>
  );
}

const RecordingPassphraseFileField = (props: Props) => {
  const pt = usePluginTranslation('ssf');
  const settings = props.value.recording ?? {};
  const set = (passphraseFileEnabled: boolean | undefined) =>
    props.onChange({ ...props.value, recording: { ...settings, passphraseFileEnabled } });
  return (
    <>
      <StudioField
        id="ssf-v2-recording-passphrase-file"
        label={pt('v2.recording.passphraseFileEnabled')}
        error={props.errors?.['recording.passphraseFileEnabled']}
      >
        {props.inherited ? (
          <Select
            id="ssf-v2-recording-passphrase-file"
            disabled={props.disabled}
            aria-describedby="ssf-v2-recording-passphrase-file-notice"
            value={
              settings.passphraseFileEnabled === undefined
                ? ''
                : String(settings.passphraseFileEnabled)
            }
            onChange={(event) =>
              set(
                event.currentTarget.value === '' ? undefined : event.currentTarget.value === 'true'
              )
            }
          >
            <option value="">{pt('v2.inherited')}</option>
            <option value="true">{pt('administration.enabled')}</option>
            <option value="false">{pt('administration.disabled')}</option>
          </Select>
        ) : (
          <Checkbox
            id="ssf-v2-recording-passphrase-file"
            disabled={props.disabled}
            aria-describedby="ssf-v2-recording-passphrase-file-notice"
            checked={settings.passphraseFileEnabled === true}
            onChange={(event) => set(event.currentTarget.checked)}
          />
        )}
      </StudioField>
      <p id="ssf-v2-recording-passphrase-file-notice">{pt('v2.recording.passphraseFileNotice')}</p>
    </>
  );
};

const recordingChoices = {
  legalBasis: ['consent', 'statutory'],
  signature: ['off', 'optional', 'required'],
  idCheck: ['off', 'optional', 'required'],
  recoveryMode: ['standard', 'enhanced'],
} as const;
const RecordingChoice = ({ field, ...props }: Props & { field: keyof typeof recordingChoices }) => {
  const pt = usePluginTranslation('ssf');
  const settings = props.value.recording ?? {};
  const set = (key: string, next: unknown) =>
    props.onChange({ ...props.value, recording: { ...settings, [key]: next } });
  return (
    <StudioField id={`ssf-v2-recording-${field}`} label={pt(`v2.recording.${field}`)}>
      <Select
        id={`ssf-v2-recording-${field}`}
        disabled={props.disabled}
        value={settings[field] ?? ''}
        onChange={(event) => set(field, event.currentTarget.value || undefined)}
      >
        <option value="">{pt('v2.recording.unspecified')}</option>
        {recordingChoices[field].map((option) => (
          <option key={option} value={option}>
            {pt(`v2.recording.options.${option}`)}
          </option>
        ))}
      </Select>
    </StudioField>
  );
};

const RecordingRetentionInput = (props: Props) => {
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

export const RecordingFields = (
  props: Props & { section?: 'settings' | 'retention' | 'wording' }
) => {
  const pt = usePluginTranslation('ssf');
  const settings = props.value.recording ?? {};
  const value = { ...props.value, recording: settings };
  const editor = { ...props, value };
  const set = (key: string, next: unknown) =>
    props.onChange({ ...props.value, recording: { ...settings, [key]: next } });
  const tenantRetention = props.section === 'retention' && !!props.inherited;
  const access = props.section === 'settings' ? props.recordingAccess : undefined;
  const showAccess = access && (access.keys || access.transfer);
  if (props.section === 'wording') return <RecordingWording {...props} />;
  return (
    <div
      className={
        tenantRetention || showAccess ? 'grid items-start gap-5 lg:grid-cols-2' : undefined
      }
    >
      <StudioSection
        title={pt(
          props.section === 'retention' ? 'v2.recording.retentionTitle' : 'v2.recording.title'
        )}
        className="rounded-lg border border-border-subtle bg-card p-4 sm:p-6"
      >
        {props.section !== 'retention' && <p>{pt('v2.recording.notice')}</p>}
        {(!props.section || props.section === 'settings') && props.inherited ? (
          <StudioField
            id="ssf-v2-recording-enabled"
            label={pt('v2.recording.enabled')}
            error={props.errors?.['recording.enabled']}
          >
            <Checkbox
              id="ssf-v2-recording-enabled"
              checked={settings.enabled === true}
              disabled={props.disabled}
              onChange={(event) => set('enabled', event.currentTarget.checked)}
            />
          </StudioField>
        ) : null}
        {!props.section || props.section === 'retention' ? (
          <>
            <RecordingRetentionInput {...props} />
            {!tenantRetention && <RecordingRetentionStatus {...props} />}
          </>
        ) : null}
        {!props.section || props.section === 'settings' ? (
          <>
            <RecordingChoice {...props} field="legalBasis" />
            <fieldset className="min-w-0 space-y-3">
              <legend className="font-semibold">{pt('v2.recording.verificationGroup')}</legend>
              <RecordingChoice {...props} field="signature" />
              <RecordingChoice {...props} field="idCheck" />
              <Field
                {...editor}
                path={['recording', 'verificationRequired']}
                labelKey="v2.recording.verificationRequired"
                kind="checkbox"
              />
            </fieldset>
            <fieldset className="min-w-0 space-y-3">
              <legend className="font-semibold">{pt('v2.recording.recoveryGroup')}</legend>
              <RecordingChoice {...props} field="recoveryMode" />
              <RecordingPassphraseFileField {...props} />
            </fieldset>
          </>
        ) : null}
        {!props.section || props.section === 'retention' ? (
          <fieldset className="min-w-0 space-y-3">
            <legend className="font-semibold">{pt('v2.recording.evidenceGroup')}</legend>
            <p className="text-sm text-muted-foreground">{pt('v2.recording.auditMinimum')}</p>
            <Field
              {...editor}
              path={['recording', 'auditRetentionHours']}
              labelKey="v2.recording.auditRetentionHours"
              kind="number"
            />
            <Field
              {...editor}
              path={['recording', 'timestampAuthorityUrl']}
              labelKey="v2.recording.timestampAuthorityUrl"
              kind="url"
            />
          </fieldset>
        ) : null}
      </StudioSection>
      {!props.section && <RecordingWording {...props} />}
      {tenantRetention && (
        <StudioSection
          className="rounded-lg border border-border-subtle bg-card p-4 sm:p-6"
          title={pt('administration.applicableRetention')}
        >
          <RecordingRetentionStatus {...props} />
        </StudioSection>
      )}
      {showAccess && (
        <RecordingAccessLinks access={access} canFollowLinks={props.canFollowLinks === true} />
      )}
    </div>
  );
};
