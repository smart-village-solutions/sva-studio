import {
  ContentProjectionStatus,
  ContentSyncSupport,
  contentErrorMessage,
} from './-content-sync-support';
import type { IamContentListQuery } from '@sva/core';
import {
  Button,
  type MainserverPrincipalControlModel,
  StudioDestructiveActionDialog,
  StudioListPageTemplate,
  StudioPersistentActionResult,
} from '@sva/studio-ui-react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import React from 'react';

import { Alert, AlertDescription } from '../../components/ui/alert';
import { useContents } from '../../hooks/use-contents';
import { useContentAccess } from '../../hooks/use-content-access';
import { t } from '../../i18n';
import { EMPTY_VISIBLE_TYPE_SENTINEL } from '../../lib/iam-content-list-api.shared';
import { readMainserverPayloadFilters } from '../../lib/mainserver-content-bindings';
import { studioContentTypes } from '../../lib/plugins';
import { useAuth } from '../../providers/auth-provider';
import {
  filterCreatableStudioContentTypes,
  filterRegisteredStudioContentItems,
  filterStudioContentTypesByAssignedModules,
  resolveStudioContentTypeLabel,
} from '../../lib/studio-content-types';
import {
  readNormalizedRouteState,
  resolveContentSortField,
  updateRouteState,
  useRestoreContentListRowFocus,
  type ContentListRouteState,
  type RouteSearchState,
} from './-content-list-route-state';
import { useContentListDeletion } from './-content-list-deletion';
import { ContentListFilters, ContentListTable } from './-content-list-table';
import { MainserverAuthoringDiagnosticsPanel } from './-mainserver-authoring-diagnostics';

const ContentMap = React.lazy(() => import('./-content-map'));
const EMPTY_PERMISSION_ACTIONS: readonly string[] = [];

export type ContentListPageProps = Readonly<{
  enabledMainserverMutationActions?: readonly string[];
  principalControl?: MainserverPrincipalControlModel;
}>;

export const ContentListPage = ({
  enabledMainserverMutationActions = [],
  principalControl,
}: ContentListPageProps) => {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as RouteSearchState;
  const auth = useAuth();
  const contentAccessApi = useContentAccess();
  const assignedModules = auth.user?.assignedModules;
  const availableContentTypes = React.useMemo(
    () => filterStudioContentTypesByAssignedModules(studioContentTypes, assignedModules),
    [assignedModules]
  );
  const routeState = React.useMemo(() => readNormalizedRouteState(search), [search]);
  const routeSortField = routeState.sort?.field;
  const routeSortDirection = routeState.sort?.direction;
  const authSessionPending = auth.isLoading || !auth.hasResolvedSession;
  const contentAccessPending =
    contentAccessApi.isLoading ||
    (contentAccessApi.permissionActions.length === 0 &&
      contentAccessApi.access === null &&
      contentAccessApi.error === null);
  const contentListEnabled =
    !authSessionPending && Boolean(auth.user) && !contentAccessPending && !contentAccessApi.error;
  const effectivePermissionActions =
    authSessionPending || contentAccessPending || contentAccessApi.error
      ? EMPTY_PERMISSION_ACTIONS
      : contentAccessApi.permissionActions;
  const unscopedPermissionActions =
    contentAccessApi.unscopedPermissionActions ?? EMPTY_PERMISSION_ACTIONS;
  const readableContentTypes = React.useMemo(
    () =>
      availableContentTypes.filter((definition) =>
        effectivePermissionActions.includes(definition.requiredReadAction)
      ),
    [availableContentTypes, effectivePermissionActions]
  );
  const visibleTypeSignature = React.useMemo(() => {
    if (readableContentTypes.length === 0) {
      return EMPTY_VISIBLE_TYPE_SENTINEL;
    }

    return readableContentTypes.map((definition) => definition.contentType).join('|');
  }, [readableContentTypes]);
  const visibleTypes = React.useMemo(
    () =>
      visibleTypeSignature === EMPTY_VISIBLE_TYPE_SENTINEL
        ? [EMPTY_VISIBLE_TYPE_SENTINEL]
        : visibleTypeSignature.split('|'),
    [visibleTypeSignature]
  );
  const contentListQuery = React.useMemo<IamContentListQuery>(
    () => ({
      page: routeState.page,
      pageSize: routeState.pageSize,
      ...(routeState.type !== 'all' ? { type: routeState.type } : {}),
      ...(routeState.q ? { q: routeState.q } : {}),
      ...(routeState.jobFilters ? { jobFilters: routeState.jobFilters } : {}),
      ...(routeState.constructionSiteFilters
        ? { constructionSiteFilters: routeState.constructionSiteFilters }
        : {}),
      ...(routeState.staticPageVersion ? { staticPageVersion: routeState.staticPageVersion } : {}),
      ...readMainserverPayloadFilters(routeState.type, (param) => routeState[param]),
      ...(routeState.categoryId ? { categoryId: routeState.categoryId } : {}),
      ...(routeState.status !== 'all' ? { status: routeState.status } : {}),
      visibleTypes,
      sortBy: resolveContentSortField(routeSortField, routeState.type),
      sortDirection: routeSortDirection ?? 'desc',
    }),
    [
      routeSortDirection,
      routeSortField,
      routeState.page,
      routeState.pageSize,
      routeState.categoryId,
      routeState.q,
      routeState.jobFilters,
      routeState.constructionSiteFilters,
      routeState.staticPageVersion,
      routeState.languageCode,
      routeState.poiId,
      routeState.status,
      routeState.type,
      visibleTypes,
      visibleTypeSignature,
    ]
  );
  const contentsApi = useContents(contentListQuery, {
    enabled: contentListEnabled && !routeState.view,
  });
  const creatableContentTypes = React.useMemo(
    () => filterCreatableStudioContentTypes(availableContentTypes, effectivePermissionActions),
    [availableContentTypes, effectivePermissionActions]
  );
  const createDisabled =
    creatableContentTypes.length === 0 &&
    (contentAccessApi.access
      ? !contentAccessApi.access.canCreate
      : contentsApi.error?.code === 'forbidden');
  const selectedCreatableType = creatableContentTypes.find(
    (definition) => definition.contentType === routeState.type
  );
  const createLabel = selectedCreatableType
    ? t('content.actions.createForType', {
        type: resolveStudioContentTypeLabel(selectedCreatableType),
      })
    : t('content.actions.create');
  const specificCreateLabels: Readonly<Record<string, string>> = {
    'news.article': t('content.actions.createNews'),
    'events.event-record': t('content.actions.createEvent'),
    'poi.point-of-interest': t('content.actions.createPoi'),
    'surveys.survey': t('content.actions.createSurvey'),
    'faq.faq': t('content.actions.createFaq'),
    'generic-items.generic-item': t('content.actions.createGenericItem'),
    'cockpit-cards.cockpit-card': t('content.actions.createCockpitCard'),
    'projects.project': t('content.actions.createProject'),
  };
  const tableCreateLabel = selectedCreatableType
    ? (specificCreateLabels[selectedCreatableType.contentType] ?? createLabel)
    : createLabel;
  const tableCreatePath = selectedCreatableType?.createPath ?? '/admin/content/new';

  const registeredContents = React.useMemo(
    () =>
      filterRegisteredStudioContentItems(
        contentsApi.contents,
        availableContentTypes,
        effectivePermissionActions
      ).map(({ item, definition }) => ({
        ...item,
        typeLabel: resolveStudioContentTypeLabel(definition),
        editPath: definition.detailPath
          .replace('$contentId', encodeURIComponent(item.id))
          .replace('$id', encodeURIComponent(item.id)),
      })),
    [availableContentTypes, contentsApi.contents, effectivePermissionActions]
  );
  const navigateSearch = React.useCallback(
    (next: Partial<ContentListRouteState>) => {
      Promise.resolve(
        navigate({
          to: '/admin/content',
          search: (current: RouteSearchState) => updateRouteState(current, next),
        })
      ).catch(() => undefined);
    },
    [navigate]
  );
  useRestoreContentListRowFocus(registeredContents);
  const { pagination } = contentsApi;
  const finalPageCount = Math.max(1, Math.ceil(pagination.total / pagination.pageSize));
  React.useEffect(() => {
    if (
      !routeState.view &&
      contentListEnabled &&
      !contentsApi.isLoading &&
      !contentsApi.error &&
      (!contentsApi.metadata || contentsApi.metadata.isTotalFinal === true) &&
      pagination.page === routeState.page &&
      pagination.pageSize === routeState.pageSize &&
      routeState.page > finalPageCount
    ) {
      void navigate({
        to: '/admin/content',
        replace: true,
        search: (current: RouteSearchState) => updateRouteState(current, { page: finalPageCount }),
      });
    }
  }, [
    routeState.view,
    contentListEnabled,
    contentsApi.isLoading,
    contentsApi.error,
    contentsApi.metadata,
    finalPageCount,
    navigate,
    pagination.page,
    pagination.pageSize,
    routeState.page,
    routeState.pageSize,
  ]);

  const {
    destructiveResult,
    setDestructiveResult,
    pendingRowDeletion,
    rowDeleteDescription,
    setPendingRowDeletion,
    rowDeletePending,
    rowDeleteError,
    setRowDeleteError,
    pendingBulkDeletion,
    bulkDialog,
    setPendingBulkDeletion,
    bulkDeletePending,
    bulkDeleteError,
    setBulkDeleteError,
    deleteFocusFallbackRef,
    confirmRowDeletion,
    confirmBulkDeletion,
    bulkActionButtons,
    canSelectContent,
  } = useContentListDeletion({
    permissionActions: effectivePermissionActions,
    enabledMainserverMutationActions,
    contentsApi,
    routeState,
    registeredContents,
    principalControl,
    unscopedPermissionActions,
  });

  return (
    <section
      ref={deleteFocusFallbackRef}
      tabIndex={-1}
      aria-label={t('content.page.title')}
      className="space-y-5"
      aria-busy={contentsApi.isLoading || authSessionPending || contentAccessPending}
    >
      <StudioListPageTemplate
        title={t('content.page.title')}
        description={t('content.page.subtitle')}
      />

      {destructiveResult ? (
        <StudioPersistentActionResult
          kind={destructiveResult.kind}
          title={destructiveResult.title ?? t('content.messages.deleteSuccessTitle')}
          description={destructiveResult.description}
          dismissLabel={t('content.actions.dismissFeedback')}
          onDismiss={() => setDestructiveResult(null)}
        />
      ) : null}

      <ContentSyncSupport
        diagnostics={contentsApi.credentialRecovery}
        metadata={contentsApi.metadata}
        error={contentsApi.error}
        pending={
          contentsApi.refreshProjectionPending ||
          (contentsApi.metadata?.hasRunningMainserverSync &&
            Boolean(contentsApi.credentialRecovery?.length))
        }
        instanceId={auth.user?.instanceId}
        contentTypes={visibleTypes}
      />
      {contentsApi.error ? (
        <Alert className="border-destructive/40 bg-destructive/5 text-destructive">
          <AlertDescription>
            <p>{contentErrorMessage(contentsApi.error)}</p>
            {contentsApi.error.safeDetails?.run_id ? (
              <p>
                {t('content.sync.runReference', {
                  reference: contentsApi.error.safeDetails.run_id,
                })}
              </p>
            ) : contentsApi.error.requestId ? (
              <p>
                {t('content.sync.requestReference', { reference: contentsApi.error.requestId })}
              </p>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      {contentAccessApi.error && !contentsApi.error ? (
        <Alert className="border-secondary/40 bg-secondary/5 text-secondary">
          <AlertDescription>{t('content.messages.accessLoadError')}</AlertDescription>
          {contentAccessApi.retry && contentAccessApi.error.status !== 403 ? (
            <Button type="button" variant="secondary" onClick={contentAccessApi.retry}>
              {t('content.diagnostics.retry')}
            </Button>
          ) : null}
        </Alert>
      ) : null}

      {!contentsApi.error && <ContentProjectionStatus metadata={contentsApi.metadata} />}

      <div role="group" aria-label={t('content.map.view')} className="flex gap-1">
        <Button
          variant={routeState.view ? 'secondary' : 'primary'}
          aria-pressed={!routeState.view}
          onClick={() => navigateSearch({ view: undefined })}
        >
          {t('content.map.table')}
        </Button>
        <Button
          variant={routeState.view ? 'primary' : 'secondary'}
          aria-pressed={Boolean(routeState.view)}
          onClick={() => navigateSearch({ view: 'map' })}
        >
          {t('content.map.map')}
        </Button>
      </div>
      {routeState.view ? (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <ContentListFilters
              routeState={routeState}
              readableContentTypes={readableContentTypes}
              navigateSearch={navigateSearch}
            />
          </div>
          {contentListEnabled && (
            <React.Suspense fallback={<p role="status">{t('content.map.loading')}</p>}>
              <ContentMap
                key={JSON.stringify(contentListQuery)}
                query={contentListQuery}
                types={readableContentTypes}
                routeState={routeState}
              />
            </React.Suspense>
          )}
        </>
      ) : (
        <ContentListTable
          query={contentListQuery}
          contentsApi={contentsApi}
          contentAccessApi={contentAccessApi}
          authSessionPending={authSessionPending}
          contentAccessPending={contentAccessPending}
          routeState={routeState}
          registeredContents={registeredContents}
          bulkActionButtons={bulkActionButtons}
          canSelectContent={canSelectContent}
          readableContentTypes={readableContentTypes}
          effectivePermissionActions={effectivePermissionActions}
          enabledMainserverMutationActions={enabledMainserverMutationActions}
          principalControl={principalControl}
          createDisabled={createDisabled}
          tableCreateLabel={tableCreateLabel}
          tableCreatePath={tableCreatePath}
          navigateSearch={navigateSearch}
          onRequestDelete={(item) => {
            setRowDeleteError(null);
            setPendingRowDeletion(item);
          }}
        />
      )}

      <MainserverAuthoringDiagnosticsPanel
        enabled={effectivePermissionActions.includes('iam.monitoring.read')}
      />

      <StudioDestructiveActionDialog
        open={pendingRowDeletion !== null}
        title={t('content.actions.deleteConfirmTitle')}
        description={rowDeleteDescription}
        confirmLabel={t('content.actions.delete')}
        pendingLabel={t('content.actions.deletePending')}
        cancelLabel={t('content.actions.cancel')}
        pending={rowDeletePending}
        errorMessage={rowDeleteError}
        fallbackFocusRef={deleteFocusFallbackRef}
        onCancel={() => {
          setRowDeleteError(null);
          setPendingRowDeletion(null);
        }}
        onConfirm={() => void confirmRowDeletion()}
      />

      <StudioDestructiveActionDialog
        open={pendingBulkDeletion !== null}
        {...bulkDialog}
        cancelLabel={t('content.actions.cancel')}
        pending={bulkDeletePending}
        errorMessage={bulkDeleteError}
        fallbackFocusRef={deleteFocusFallbackRef}
        onCancel={() => {
          setBulkDeleteError(null);
          setPendingBulkDeletion(null);
        }}
        onConfirm={() => void confirmBulkDeletion()}
      />
    </section>
  );
};
