/** Independently saved tenant pages over the existing SSF content aggregate. */
import { SsfFieldHelp } from './admin.field-help.js';
import { usePluginTranslation } from '@sva/plugin-sdk';
import {
  Button,
  StudioErrorState,
  StudioFormActionBar,
  StudioFormSummary,
  StudioLoadingState,
  StudioOverviewPageTemplate,
  StudioSection,
} from '@sva/studio-ui-react';
import { SsfRuntimeV2Editor } from './admin.content-v2-runtime-fields.js';
import { useSsfTenantEditor } from './admin.content-v2-tenant-state.js';
import { TenantOverview } from './admin.content-v2-overview.js';
import type { SsfTenantEditorPage } from './content-v2-editor-contracts.js';
import {
  resolveRecordingRetentionHours,
  ssfRecordingSettingsSchema,
} from './content-v2-recording.js';
import { effectiveSsfRuntimeFieldsV2 } from './content-v2-overrides.js';
type Editor = ReturnType<typeof useSsfTenantEditor>;
const recordingPolicyFields = [
  'legalBasis',
  'signature',
  'idCheck',
  'retentionHours',
  'auditRetentionHours',
  'timestampAuthorityUrl',
] as const;

const TenantStatus = ({ editor }: { editor: Editor }) => {
  const pt = usePluginTranslation('ssf');
  const { status, load, errors } = editor;
  const policyErrors = recordingPolicyFields.filter((field) => errors[`recording.${field}`]);
  if (status === 'invalid' && policyErrors.length) {
    return (
      <div role="alert" className="space-y-2 text-sm text-destructive">
        <p>{pt('v2.recording.policyInvalid')}</p>
        <ul className="list-disc space-y-1 ps-5">
          {policyErrors.map((field) => (
            <li key={field}>
              <strong>{pt(`v2.recording.${field}`)}</strong> {errors[`recording.${field}`]}
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <>
      {' '}
      {status === 'conflict' ? (
        <div className="space-y-3">
          <StudioFormSummary kind="error">{pt('administration.conflict')}</StudioFormSummary>
          <Button type="button" variant="secondary" onClick={() => void load()}>
            {pt('administration.reloadDiscard')}
          </Button>
        </div>
      ) : status === 'error' || status === 'invalid' ? (
        <StudioFormSummary kind="error">
          {pt(status === 'invalid' ? 'v2.invalid' : 'status.saveError')}
        </StudioFormSummary>
      ) : status === 'saved' ? (
        <StudioFormSummary kind="success">{pt('status.saved')}</StudioFormSummary>
      ) : null}
    </>
  );
};
const TenantForm = ({
  editor,
  page,
  canManage,
  canTransfer,
}: {
  editor: Editor;
  page: SsfTenantEditorPage;
  canManage: boolean;
  canTransfer: boolean;
}) => {
  const pt = usePluginTranslation('ssf');
  const { saved, draft, formRef, epoch, errors, suspended, status, save, discard } = editor;
  if (!saved?.runtimeTemplate || !draft) return null;
  return (
    <div ref={formRef} className="space-y-5">
      <TenantStatus editor={editor} />
      <SsfRuntimeV2Editor
        key={epoch}
        page={page}
        value={draft}
        inherited={saved.runtimeTemplate}
        onChange={editor.change}
        errors={errors}
        disabled={editor.disabled}
        supportedLanguages={saved.supportedLanguages}
        savedTenantRetention={editor.baseline?.recording?.retentionHours}
        canFollowLinks={!editor.dirty && !suspended && status !== 'saving'}
        recordingAccess={
          page === 'recordings' ? { keys: canManage, transfer: canTransfer } : undefined
        }
      />
      {canManage ? (
        <StudioFormActionBar>
          <Button
            type="button"
            variant="secondary"
            disabled={status === 'saving'}
            onClick={discard}
          >
            {pt('actions.discard')}
          </Button>
          <Button
            type="button"
            disabled={status === 'saving' || suspended}
            onClick={() => void save()}
          >
            {pt(status === 'saving' ? 'actions.saving' : 'actions.save')}
          </Button>
        </StudioFormActionBar>
      ) : null}
    </div>
  );
};
export const SsfTenantContentV2Page = ({
  canManage,
  canTransfer = false,
  page = 'appearance',
}: {
  canManage: boolean;
  canTransfer?: boolean;
  page?: SsfTenantEditorPage | 'overview';
}) => {
  const pt = usePluginTranslation('ssf');
  const editor = useSsfTenantEditor(page, canManage);
  const { status, saved, draft, load } = editor;
  if (status === 'loading') return <StudioLoadingState>{pt('status.loading')}</StudioLoadingState>;
  if (!saved)
    return (
      <StudioErrorState>
        <Button type="button" onClick={() => void load()}>
          {pt('status.loadError')}
        </Button>
      </StudioErrorState>
    );
  return (
    <StudioOverviewPageTemplate
      title={pt(`administration.pages.${page}`)}
      description={pt(`administration.descriptions.${page}`)}
    >
      <p className="text-sm text-muted-foreground">
        <SsfFieldHelp hint="inheritance" />
      </p>
      {!saved.runtimeTemplate || !draft ? (
        <StudioSection title={pt('v2.template')}>
          <p>{pt('v2.notConfigured')}</p>
        </StudioSection>
      ) : page === 'overview' ? (
        <TenantOverview
          value={effectiveSsfRuntimeFieldsV2(saved.runtimeTemplate, saved.overrides)}
          retentionHours={resolveRecordingRetentionHours(
            saved.runtimeTemplate.recording?.retentionHours,
            ssfRecordingSettingsSchema.parse(saved.overrides?.['recording'] ?? {}).retentionHours
          )}
        />
      ) : (
        <TenantForm editor={editor} page={page} canManage={canManage} canTransfer={canTransfer} />
      )}
    </StudioOverviewPageTemplate>
  );
};
