import {
  MainserverApiError,
  normalizeListSearch,
  readSessionAccessSnapshot,
  subscribeSessionAccessSnapshot,
  usePluginTranslation,
} from '@sva/plugin-sdk';
import {
  Button,
  isMainserverPrincipalReady,
  StudioDestructiveActionDialog,
  StudioDetailPageTemplate,
  StudioErrorState,
  StudioLoadingState,
  useStudioTableInvalidation,
  type MainserverPrincipalControlModel,
} from '@sva/studio-ui-react';
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useState, useSyncExternalStore } from 'react';

import { tourDetailPath, toursPath } from './descriptor.js';
import { TourDetailContent, type TourDetailFields } from './tour-detail-content.js';
import { TourEditPage } from './tour-edit-page.js';
import {
  deleteTour,
  getTourDeletionImpact,
  setTourVisibility,
  type TourDeletionImpact,
} from './tour-lifecycle.js';
import { apiPath, summaryFields, useTourRead, type TourSummary } from './tours.pages.js';

type TourDetail = TourSummary & TourDetailFields;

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
  const navigate = useNavigate();
  const invalidate = useStudioTableInvalidation();
  const [pending, setPending] = useState(false);
  const [deleteDialog, setDeleteDialog] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const [impact, setImpact] = useState<{ scope: string; data: TourDeletionImpact }>();
  const [impactChanged, setImpactChanged] = useState(false);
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
  const editControl =
    canUpdate && access.permissionActions.includes('tours.update') ? principalControl : undefined;
  const principal = principalControl?.value;
  const ready =
    principalControl && principal && isMainserverPrincipalReady(principalControl, principal);
  const canChangeVisibility =
    ready &&
    editControl &&
    access.permissionActions.includes(
      tour?.visible === true ? 'content.changeStatus' : 'content.publish'
    );
  const mayDelete = ready && canDelete && access.permissionActions.includes('tours.delete');
  const actionScope = JSON.stringify([scope, id, principal]);
  const confirmedImpact = impact?.scope === actionScope ? impact.data : undefined;
  const closeDelete = () => {
    setDeleteDialog(undefined);
    setImpact(undefined);
    setImpactChanged(false);
    setActionError(undefined);
  };

  const changeLifecycle = async (visible?: boolean) => {
    if (
      !principal ||
      !tour ||
      pending ||
      (visible === undefined ? !mayDelete : !canChangeVisibility)
    )
      return;
    setActionError(undefined);
    setPending(true);
    try {
      if (visible === undefined) {
        const deletionImpact = confirmedImpact ?? (await getTourDeletionImpact(id, principal));
        if (!confirmedImpact && deletionImpact.confirmation) {
          setImpact({ scope: actionScope, data: deletionImpact });
          setImpactChanged(false);
          return;
        }
        await deleteTour(id, principal, deletionImpact.confirmation);
        closeDelete();
        await navigate({ to: toursPath, search });
      } else {
        await setTourVisibility(id, visible, principal);
        await result.refetch();
      }
      await invalidate(['tours']);
    } catch (error) {
      if (
        error instanceof MainserverApiError &&
        error.code === 'tour_delete_confirmation_required'
      ) {
        setImpact(undefined);
        setImpactChanged(true);
      }
      setActionError(actionScope);
    } finally {
      setPending(false);
    }
  };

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
        tour && editControl && isMainserverPrincipalReady(editControl, editControl.value) ? (
          <Button
            type="button"
            disabled={pending}
            onClick={() => setEditing({ id, scope, control: editControl })}
          >
            {pt('edit')}
          </Button>
        ) : undefined
      }
      actions={
        <>
          <Button asChild variant="secondary">
            <Link to={toursPath} search={search}>
              {pt('back')}
            </Link>
          </Button>
          {tour && canChangeVisibility ? (
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() => void changeLifecycle(tour.visible !== true)}
            >
              {pt(tour.visible === true ? 'withdraw' : 'publish')}
            </Button>
          ) : null}
          {tour && mayDelete ? (
            <Button
              type="button"
              variant="destructive"
              disabled={pending}
              onClick={() => {
                closeDelete();
                setDeleteDialog(actionScope);
              }}
            >
              {pt('actions.delete')}
            </Button>
          ) : null}
        </>
      }
    >
      {actionError === actionScope && deleteDialog !== actionScope ? (
        <StudioErrorState>{pt('lifecycleUnconfirmed')}</StudioErrorState>
      ) : null}
      <StudioDestructiveActionDialog
        open={Boolean(tour && mayDelete && deleteDialog === actionScope)}
        title={pt(confirmedImpact ? 'deleteSharedTitle' : 'deleteTitle')}
        description={pt(confirmedImpact ? 'deleteSharedDescription' : 'deleteDescription', {
          name: tour?.name || pt('title'),
        })}
        confirmLabel={pt(confirmedImpact ? 'deleteSharedConfirm' : 'actions.delete')}
        pendingLabel={pt('deleting')}
        cancelLabel={pt('cancel')}
        pending={pending}
        errorMessage={
          actionError === actionScope
            ? pt(impactChanged ? 'deleteImpactChanged' : 'lifecycleUnconfirmed')
            : null
        }
        onConfirm={() => void changeLifecycle()}
        onCancel={closeDelete}
      >
        {confirmedImpact ? (
          <div aria-live="polite">
            <ul className="list-disc space-y-1 pl-5">
              {confirmedImpact.otherTours.map((other) => (
                <li key={other.id}>
                  <Link
                    to={tourDetailPath}
                    params={{ id: other.id }}
                    onClick={closeDelete}
                    className="underline"
                  >
                    {other.name || other.id}
                  </Link>
                </li>
              ))}
            </ul>
            {confirmedImpact.hiddenTourCount > 0 ? (
              <p>{pt('deleteHiddenTours', { count: confirmedImpact.hiddenTourCount })}</p>
            ) : null}
          </div>
        ) : null}
      </StudioDestructiveActionDialog>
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
    </StudioDetailPageTemplate>
  );
}
