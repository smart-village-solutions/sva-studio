import {
  normalizeListSearch,
  readSessionAccessSnapshot,
  subscribeSessionAccessSnapshot,
  usePluginTranslation,
} from '@sva/plugin-sdk';
import {
  isMainserverPrincipalReady,
  StudioDetailPageTemplate,
  StudioErrorState,
  StudioLoadingState,
  type MainserverPrincipalControlModel,
} from '@sva/studio-ui-react';
import { useParams, useSearch } from '@tanstack/react-router';
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';

import { TourDetailContent, type TourDetailFields } from './tour-detail-content.js';
import { TourEditPage } from './tour-edit-page.js';
import { TourDeleteDialog, TourStatusActions, useLifecycle } from './tour-lifecycle-controls.js';
import { apiPath, summaryFields, useTourRead, type TourSummary } from './tours.pages.js';

type TourDetailRecord = TourSummary & TourDetailFields;
type Translator = ReturnType<typeof usePluginTranslation>;
type DetailRead = ReturnType<typeof useTourRead<{ data: TourDetailRecord }>>;

function TourDetailData({ result, pt }: { result: DetailRead; pt: Translator }) {
  const tour = result.data?.data;
  return (
    <>
      {result.loading ? <StudioLoadingState>{pt('loading')}</StudioLoadingState> : null}
      {result.error ? (
        <StudioErrorState onRetry={tour ? () => void result.refetch() : undefined}>
          {pt(result.error)}
        </StudioErrorState>
      ) : null}
      {tour ? (
        <>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {summaryFields(pt).map(({ id, header, cell }) => (
              <div key={id}>
                <dt className="font-medium">{header}</dt>
                <dd>{cell(tour)}</dd>
              </div>
            ))}
          </dl>
          <TourDetailContent tour={tour} pt={pt} />
        </>
      ) : null}
    </>
  );
}

function tourCapabilities({
  canUpdate,
  canDelete,
  principalControl,
  tour,
  access,
}: {
  canUpdate?: boolean;
  canDelete?: boolean;
  principalControl?: MainserverPrincipalControlModel;
  tour?: TourDetailRecord;
  access: ReturnType<typeof readSessionAccessSnapshot>;
}) {
  const editControl =
    canUpdate && access.permissionActions.includes('tours.update') ? principalControl : undefined;
  const principal = principalControl?.value;
  const ready = Boolean(
    principalControl && principal && isMainserverPrincipalReady(principalControl, principal)
  );
  const visible = tour?.visible === true;
  const mayEdit = Boolean(tour && ready && editControl);
  const canChangeVisibility =
    mayEdit &&
    access.permissionActions.includes(visible ? 'content.changeStatus' : 'content.publish');
  const mayDelete = Boolean(
    tour && ready && canDelete && access.permissionActions.includes('tours.delete')
  );
  return { editControl, principal, visible, mayEdit, canChangeVisibility, mayDelete };
}

type DetailProps = {
  canUpdate?: boolean;
  canDelete?: boolean;
  authorizationPending?: boolean;
  principalControl?: MainserverPrincipalControlModel;
};

export function TourDetailPage(props: DetailProps) {
  const id = useParams({ strict: false, select: (params) => (params as { id: string }).id });
  return <TourDetail key={id} id={id} {...props} />;
}

function TourDetail({
  id,
  canUpdate,
  canDelete,
  authorizationPending = false,
  principalControl,
}: DetailProps & { id: string }) {
  const pt = usePluginTranslation('tours');
  const search = normalizeListSearch(useSearch({ strict: false }));
  const result = useTourRead<{ data: TourDetailRecord }>(`${apiPath}/${encodeURIComponent(id)}`);
  const tour = result.data?.data;
  const access = useSyncExternalStore(
    subscribeSessionAccessSnapshot,
    readSessionAccessSnapshot,
    readSessionAccessSnapshot
  );
  const scope = JSON.stringify([access.subjectId, access.instanceId, access.organizationId]);
  const { editControl, principal, visible, mayEdit, canChangeVisibility, mayDelete } =
    tourCapabilities({ canUpdate, canDelete, principalControl, tour, access });
  const lifecycle = useLifecycle({ id, scope, search, principal, refetch: result.refetch });

  const keepDuringAuthorization =
    authorizationPending &&
    access.permissionActions.includes('tours.update') &&
    result.isAvailable &&
    Boolean(tour) &&
    !result.error;
  const { editor, editorMatchesContext, onDraftChange } = useTourEditorScope(
    scope,
    mayEdit && !authorizationPending ? editControl : undefined,
    keepDuringAuthorization
  );

  const actions = (disabled = false) => (
    <TourStatusActions
      pt={pt}
      search={search}
      visible={visible}
      canChangeVisibility={canChangeVisibility}
      mayDelete={mayDelete}
      lifecycle={lifecycle}
      disabled={disabled || authorizationPending}
    />
  );
  const lifecycleFeedback = (
    <>
      {lifecycle.failed && !lifecycle.deleteOpen ? (
        <StudioErrorState>{pt('lifecycleUnconfirmed')}</StudioErrorState>
      ) : null}
      <TourDeleteDialog
        tour={tour}
        allowed={mayDelete}
        disabled={authorizationPending}
        pt={pt}
        lifecycle={lifecycle}
      />
    </>
  );
  const readOnly = (
    <StudioDetailPageTemplate title={tour?.name || pt('title')} actions={actions()}>
      {lifecycleFeedback}
      <TourDetailData result={result} pt={pt} />
    </StudioDetailPageTemplate>
  );

  if (!editor) return readOnly;
  const showEditorContext =
    editorMatchesContext || (keepDuringAuthorization && editor.scope === scope);
  return (
    <TourEditPage
      key={editor.key}
      id={id}
      principalControl={editor.control}
      canSave={editorMatchesContext}
      canEditDraft={showEditorContext}
      lifecyclePending={lifecycle.pending || lifecycle.deleteOpen}
      actions={editorMatchesContext ? actions : () => actions(true)}
      feedback={showEditorContext ? lifecycleFeedback : null}
      publicationStatus={showEditorContext ? publicationLabel(tour, pt) : undefined}
      readOnly={readOnly}
      onDraftChange={onDraftChange}
      onSaved={() => void result.refetch()}
    />
  );
}

function publicationLabel(tour: TourDetailRecord | undefined, pt: Translator) {
  if (tour?.visible == null) return undefined;
  return pt(tour.visible ? 'published' : 'unpublished');
}

function useTourEditorScope(
  scope: string,
  control: MainserverPrincipalControlModel | undefined,
  keepDuringAuthorization: boolean
) {
  type Editor = {
    key: string;
    scope: string;
    control: MainserverPrincipalControlModel;
  };
  const [draftEditor, setDraftEditor] = useState<Editor>();
  const confirmedEditor = useRef<Editor | undefined>(undefined);
  const key = JSON.stringify([scope, control?.value]);
  useLayoutEffect(() => {
    if (control) confirmedEditor.current = { key, scope, control };
    else if (!keepDuringAuthorization || confirmedEditor.current?.scope !== scope) {
      confirmedEditor.current = undefined;
    }
  }, [control, key, keepDuringAuthorization, scope]);
  const retained =
    keepDuringAuthorization && confirmedEditor.current?.scope === scope
      ? confirmedEditor.current
      : undefined;
  const editor = draftEditor ?? (control ? { key, scope, control } : retained);
  return {
    editor,
    editorMatchesContext: Boolean(control && editor?.key === key),
    onDraftChange: (hasDraft: boolean) =>
      setDraftEditor((current) => (hasDraft ? (current ?? editor) : undefined)),
  };
}
