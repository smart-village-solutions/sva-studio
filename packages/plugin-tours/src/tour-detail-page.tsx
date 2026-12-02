import { normalizeListSearch, usePluginTranslation } from '@sva/plugin-sdk';
import { StudioDetailPageTemplate } from '@sva/studio-ui-react';
import { useParams, useSearch } from '@tanstack/react-router';

import { TourEditorPrincipalField, TourPrincipalField } from './tour-create-fields.js';
import { TourDetailData, type TourDetailRecord } from './tour-detail-content.js';
import { TourEditPage } from './tour-edit-page.js';
import {
  TourLifecycleFeedback,
  TourStatusActions,
  useLifecycle,
} from './tour-lifecycle-controls.js';
import { useTourDetailContext, type DetailProps } from './tour-detail-context.js';

type Translator = ReturnType<typeof usePluginTranslation>;

export function TourDetailPage(props: DetailProps) {
  const id = useParams({ strict: false, select: (params) => (params as { id: string }).id });
  return <TourDetail key={id} id={id} {...props} />;
}

function TourDetail(props: DetailProps & { id: string }) {
  const { id, authorizationPending = false } = props;
  const pt = usePluginTranslation('tours');
  const search = normalizeListSearch(useSearch({ strict: false }));
  const {
    result,
    scope,
    tour,
    principalControl,
    choosePrincipal,
    principal,
    visible,
    canChangeVisibility,
    mayDelete,
    editor,
    canSave,
    canEditDraft,
    onDraftChange,
  } = useTourDetailContext(props);
  const lifecycle = useLifecycle({ id, scope, search, principal, refetch: result.refetch });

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
    <TourLifecycleFeedback
      tour={tour}
      allowed={mayDelete}
      disabled={authorizationPending}
      pt={pt}
      lifecycle={lifecycle}
    />
  );
  const principalField =
    principalControl && principal ? (
      <TourPrincipalField
        pt={pt}
        mode="edit"
        principal={principal}
        principalControl={principalControl}
        onChange={choosePrincipal}
      />
    ) : null;
  const principalLocked = authorizationPending || lifecycle.pending || lifecycle.deleteOpen;
  const readOnly = (
    <StudioDetailPageTemplate title={tour?.name || pt('title')} actions={actions()}>
      {lifecycleFeedback}
      <TourEditorPrincipalField field={principalField} locked={principalLocked} />
      <TourDetailData result={result} pt={pt} />
    </StudioDetailPageTemplate>
  );

  if (!editor) return readOnly;
  return (
    <TourEditPage
      key={editor.key}
      id={id}
      principalControl={editor.control}
      principalField={principalField}
      principalLocked={principalLocked || !canSave}
      canSave={canSave}
      canEditDraft={canEditDraft}
      lifecyclePending={lifecycle.pending || lifecycle.deleteOpen}
      actions={canSave ? actions : () => actions(true)}
      feedback={canEditDraft ? lifecycleFeedback : null}
      publicationStatus={canEditDraft ? publicationLabel(tour, pt) : undefined}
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
