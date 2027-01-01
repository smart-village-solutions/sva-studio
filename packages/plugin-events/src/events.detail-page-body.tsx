import { EventTemplates } from './events.templates.js';
import { Link } from '@tanstack/react-router';
import {
  Button,
  MainserverDeviationSummary,
  MainserverPrincipalControl,
  resolveMainserverPrincipalOptions,
  StudioFormSummary,
  StudioPersistentFormError,
  StudioMediaReferenceRetryAction,
  StudioPersistentActionResult,
} from '@sva/studio-ui-react';
import { EventsDetailDeleteDialog } from './events.detail-delete.js';
import { EventsDetailEditorTabs } from './events.detail-editor-tabs.js';
import { EventsDetailMediaPicker } from './events.detail-media-picker.js';
import type { EventsDetailPageViewProps } from './events.detail-page-view.js';

const EventsDetailSaveStatus = ({
  status,
  pt,
  reloadCurrentContext,
}: Pick<EventsDetailPageViewProps, 'status' | 'pt' | 'reloadCurrentContext'>) => {
  if (!status) return null;
  if (status.kind !== 'error')
    return <StudioFormSummary kind={status.kind}>{status.text}</StudioFormSummary>;
  return (
    <StudioPersistentFormError
      message={status.text}
      requestId={status.requestId}
      requestIdLabel={status.requestId ? pt('messages.requestReference') : undefined}
      copyRequestIdLabel={status.requestId ? pt('messages.copyRequestReference') : undefined}
      requestIdCopiedLabel={status.requestId ? pt('messages.requestReferenceCopied') : undefined}
      requestIdCopyFailedLabel={status.requestId ? pt('messages.copyRequestReference') : undefined}
      retryLabel={
        status.errorCode === 'stale_mainserver_context'
          ? pt('actions.reloadCurrentContext')
          : undefined
      }
      onRetry={
        status.errorCode === 'stale_mainserver_context'
          ? () => void reloadCurrentContext()
          : undefined
      }
    />
  );
};

const EventsDeleteNavigationStatus = ({
  deletion,
  pt,
}: Pick<EventsDetailPageViewProps, 'deletion' | 'pt'>) =>
  deletion.navigationFailed ? (
    <StudioPersistentActionResult
      kind="success"
      title={pt('messages.deleteSuccess')}
      description={pt('messages.deleteNavigationError')}
      actions={
        <Button asChild size="sm" variant="secondary">
          <Link to="/admin/content">{pt('actions.back')}</Link>
        </Button>
      }
    />
  ) : null;

const EventsDetailStatus = ({
  deletion,
  methods,
  status,
  pt,
  actingPrincipalType,
  setActingPrincipalType,
  mode,
  principalControl,
  deviations,
  deviationFieldLabels,
  media,
  setStatus,
  reloadCurrentContext,
}: EventsDetailPageViewProps) => (
  <>
    <EventsDeleteNavigationStatus deletion={deletion} pt={pt} />
    <EventsDetailSaveStatus status={status} pt={pt} reloadCurrentContext={reloadCurrentContext} />
    {mode === 'create' && media.leaveGuard.createdContentId ? (
      <StudioFormSummary kind="success">
        {!media.mediaReferenceSync.hasPendingRetry &&
        (methods.formState.isDirty || media.mediaDirty) ? (
          <span className="block">{pt('messages.unsavedAfterCreate')}</span>
        ) : null}
        <Link to="/admin/events/$id" params={{ id: media.leaveGuard.createdContentId }}>
          {pt('actions.openSavedContent')}
        </Link>
      </StudioFormSummary>
    ) : null}
    <div
      className={
        mode === 'create'
          ? 'has-[select]:rounded-lg has-[select]:border has-[select]:border-border-subtle has-[select]:bg-card has-[select]:p-4 sm:has-[select]:p-6'
          : undefined
      }
    >
      <MainserverPrincipalControl
        fixedLabel={mode === 'create' ? pt('create.responsible') : undefined}
        id="events-acting-principal"
        label={pt(mode === 'create' ? 'principal.createAs' : 'principal.actAs')}
        description={pt('principal.description')}
        value={actingPrincipalType}
        options={resolveMainserverPrincipalOptions(principalControl, {
          value: actingPrincipalType,
          label: pt(`principal.${actingPrincipalType}`),
        })}
        onChange={setActingPrincipalType}
        readinessByPrincipal={principalControl?.readinessByPrincipal}
        readinessMessage={principalControl?.readinessMessage}
      />
    </div>
    <MainserverDeviationSummary
      deviations={deviations}
      title={pt('messages.degradedDataWarning')}
      fieldLabel={(field) =>
        pt('messages.degradedField', {
          field: deviationFieldLabels[field] ?? field,
        })
      }
    />
    <StudioMediaReferenceRetryAction
      controller={media.mediaReferenceSync}
      label={pt('actions.retryMediaReferences')}
      onSuccess={() => {
        media.leaveGuard.acknowledgeReferenceRetry();
        setStatus({ kind: 'success', text: pt('messages.mediaReferenceRetrySuccess') });
      }}
      onFailure={() =>
        setStatus({ kind: 'error', text: pt('messages.mediaReferencePartialFailure') })
      }
    />
  </>
);

function EventsEditorFields(props: EventsDetailPageViewProps) {
  const {
    pt,
    media,
    canUploadMedia,
    mode,
    contentId,
    tabs,
    activeTab,
    handleTabChange,
    categoryOptions,
    categoryOptionsError,
    categoryOptionsLoading,
    loadedItem,
    canSelectMedia,
    mediaReferencesReady,
    saveFeedback,
  } = props;
  return (
    <EventsDetailEditorTabs
      readOnly={props.readOnly}
      pt={pt}
      mode={mode}
      contentId={contentId}
      tabs={tabs}
      activeTab={activeTab}
      handleTabChange={handleTabChange}
      categoryOptions={categoryOptions}
      categoryOptionsError={categoryOptionsError}
      categoryOptionsLoading={categoryOptionsLoading}
      loadedItem={loadedItem}
      mediaUsages={media.mediaUsages}
      addManualMedia={media.addManualMedia}
      onChangeMediaUsages={(usages) => {
        media.setMediaUsages(usages);
        media.setRequiresReferenceSync(
          (current) => current || usages.some((usage) => Boolean(usage.assetId))
        );
      }}
      canSelectMedia={canSelectMedia}
      canUploadMedia={canUploadMedia}
      mediaEditingDisabled={!mediaReferencesReady || saveFeedback.status === 'saving'}
      onOpenMediaPicker={(pickerMode) =>
        pickerMode === 'upload' ? media.mediaPicker.openUpload() : media.mediaPicker.openLibrary()
      }
    />
  );
}

export function EventsDetailPageBody(props: EventsDetailPageViewProps) {
  const { methods, pt, deletion, media, canUploadMedia, canUpdateMedia, navigate, formId, submit } =
    props;
  return (
    <>
      <EventsDetailDeleteDialog
        deletion={deletion}
        title={methods.getValues('title') || pt('detail.editTitle')}
        pt={pt}
      />
      <EventsDetailMediaPicker
        media={media}
        canUploadMedia={canUploadMedia}
        canUpdateMedia={canUpdateMedia}
        navigate={navigate}
      />
      {props.accessCapabilities.canCreate && !props.readOnly && <EventTemplates {...props} />}
      <form
        onInvalidCapture={(event) =>
          event.target instanceof HTMLElement &&
          event.target.closest('details')?.setAttribute('open', '')
        }
        id={formId}
        noValidate
        onSubmit={(event) => void submit(event)}
        className="space-y-5"
      >
        <EventsDetailStatus {...props} />
        <EventsEditorFields {...props} />
      </form>
    </>
  );
}
