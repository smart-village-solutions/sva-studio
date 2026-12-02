import {
  normalizeListSearch,
  readSessionAccessSnapshot,
  subscribeSessionAccessSnapshot,
  usePluginTranslation,
} from '@sva/plugin-sdk';
import {
  Button,
  isMainserverPrincipalReady,
  StudioDetailPageTemplate,
  StudioErrorState,
  StudioLoadingState,
  type MainserverPrincipalControlModel,
} from '@sva/studio-ui-react';
import { useParams, useSearch } from '@tanstack/react-router';
import { useState, useSyncExternalStore } from 'react';

import { TourDetailContent, type TourDetailFields } from './tour-detail-content.js';
import { TourEditPage } from './tour-edit-page.js';
import { TourDeleteDialog, TourStatusActions, useLifecycle } from './tour-lifecycle-controls.js';
import { apiPath, summaryFields, useTourRead, type TourSummary } from './tours.pages.js';

type TourDetail = TourSummary & TourDetailFields;
type Translator = ReturnType<typeof usePluginTranslation>;
type DetailRead = ReturnType<typeof useTourRead<{ data: TourDetail }>>;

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
  tour?: TourDetail;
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

export function TourDetailPage({
  canUpdate,
  canDelete,
  principalControl,
}: {
  canUpdate?: boolean;
  canDelete?: boolean;
  principalControl?: MainserverPrincipalControlModel;
}) {
  const pt = usePluginTranslation('tours');
  const id = useParams({ strict: false, select: (params) => (params as { id: string }).id });
  const search = normalizeListSearch(useSearch({ strict: false }));
  const result = useTourRead<{ data: TourDetail }>(`${apiPath}/${encodeURIComponent(id)}`);
  const tour = result.data?.data;
  const [editing, setEditing] = useState<{
    id: string;
    scope: string;
    control: MainserverPrincipalControlModel;
  }>();
  const access = useSyncExternalStore(
    subscribeSessionAccessSnapshot,
    readSessionAccessSnapshot,
    readSessionAccessSnapshot
  );
  const scope = JSON.stringify([access.subjectId, access.instanceId, access.organizationId]);
  const { editControl, principal, visible, mayEdit, canChangeVisibility, mayDelete } =
    tourCapabilities({ canUpdate, canDelete, principalControl, tour, access });
  const lifecycle = useLifecycle({ id, scope, search, principal, refetch: result.refetch });

  if (editing?.id === id)
    return (
      <TourEditPage
        key={id}
        id={id}
        principalControl={editing.control}
        canSave={scope === editing.scope && editControl?.value === editing.control.value}
      />
    );

  return (
    <StudioDetailPageTemplate
      title={tour?.name || pt('title')}
      primaryAction={
        mayEdit && editControl ? (
          <Button
            type="button"
            disabled={lifecycle.pending}
            onClick={() => setEditing({ id, scope, control: editControl })}
          >
            {pt('edit')}
          </Button>
        ) : undefined
      }
      actions={
        <TourStatusActions
          pt={pt}
          search={search}
          visible={visible}
          canChangeVisibility={canChangeVisibility}
          mayDelete={mayDelete}
          lifecycle={lifecycle}
        />
      }
    >
      {lifecycle.failed && !lifecycle.deleteOpen ? (
        <StudioErrorState>{pt('lifecycleUnconfirmed')}</StudioErrorState>
      ) : null}
      <TourDeleteDialog tour={tour} allowed={mayDelete} pt={pt} lifecycle={lifecycle} />
      <TourDetailData result={result} pt={pt} />
    </StudioDetailPageTemplate>
  );
}
