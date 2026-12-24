import type { IamInstanceListItem } from '@sva/core';
import {
  Button,
  type StudioColumnDef,
  StudioDataTable,
  StudioActionMenu,
  StudioListPageTemplate,
  StudioTableValueAction,
} from '@sva/studio-ui-react';
import { Link } from '@tanstack/react-router';
import React from 'react';

import {
  createStudioDataTableLabels,
  createStudioDataTableSortingLabels,
} from '../../../components/studio-data-table-labels';
import { IamRuntimeDiagnosticDetails } from '../../../components/iam-runtime-diagnostic-details';
import { Alert, AlertDescription } from '../../../components/ui/alert';
import { Badge } from '../../../components/ui/badge';
import { Card } from '../../../components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../../components/ui/dialog';
import { Input } from '../../../components/ui/input';
import { Label } from '../../../components/ui/label';
import { Select } from '../../../components/ui/select';
import { useInstances } from '../../../hooks/use-instances';
import { t } from '../../../i18n';
import { listRootMainserverInterfaces } from '../../../lib/iam-api-instances';
import type { RootMainserverInterfaceListEntry } from '../../../lib/iam-api-instance-types';
import { getErrorMessage } from './-instance-error-messages';
import { InstanceAuditRunSection } from './-instance-audit-run-section';
import { INSTANCE_STATUS_LABELS } from './-instances-shared-types';

type InstanceRow = IamInstanceListItem;

const PrimaryHostnameCell = ({ instance }: { instance: InstanceRow }) => (
  <a
    href={`https://${instance.primaryHostname}`}
    target="_blank"
    rel="noopener noreferrer"
    className="text-primary underline-offset-4 hover:underline"
  >
    {instance.primaryHostname}
  </a>
);

const InstanceStatusCell = ({ instance }: { instance: InstanceRow }) => (
  <Badge variant="outline">{t(INSTANCE_STATUS_LABELS[instance.status])}</Badge>
);

export const InstancesPage = () => {
  const studioDataTableLabels = createStudioDataTableLabels();
  const studioDataTableSortingLabels = createStudioDataTableSortingLabels();
  const instancesApi = useInstances();
  const [deleteTarget, setDeleteTarget] = React.useState<InstanceRow | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = React.useState('');
  const [deleting, setDeleting] = React.useState(false);
  const deleteTargetId = deleteTarget?.instanceId ?? '';
  const expectedDeleteConfirmation = `DELETE ${deleteTargetId}`;
  const deletionDisabled = deleting || deleteConfirmation !== expectedDeleteConfirmation;
  const submitDeletion = async () => {
    if (!deleteTarget || deletionDisabled) return;
    setDeleting(true);
    try {
      const result = await instancesApi.deleteInstance(
        deleteTarget.instanceId,
        deleteTarget.updatedAt,
        deleteConfirmation
      );
      if (result) {
        setDeleteTarget(null);
        setDeleteConfirmation('');
      }
    } finally {
      setDeleting(false);
    }
  };
  const [auditExpanded, setAuditExpanded] = React.useState(false);
  const [mainserverEntries, setMainserverEntries] = React.useState<
    ReadonlyMap<string, RootMainserverInterfaceListEntry>
  >(new Map());
  const [mainserverLoadError, setMainserverLoadError] = React.useState(false);
  const [mainserverLoading, setMainserverLoading] = React.useState(true);

  React.useEffect(() => {
    let current = true;
    void listRootMainserverInterfaces()
      .then(({ data }) => {
        if (current)
          setMainserverEntries(new Map(data.entries.map((entry) => [entry.instanceId, entry])));
      })
      .catch(() => {
        if (current) setMainserverLoadError(true);
      })
      .finally(() => {
        if (current) setMainserverLoading(false);
      });
    return () => {
      current = false;
    };
  }, []);

  const instanceColumns = React.useMemo<readonly StudioColumnDef<InstanceRow>[]>(
    () => [
      {
        id: 'displayName',
        header: t('admin.instances.table.headerName'),
        cell: (instance) => (
          <div>
            <StudioTableValueAction asChild emphasis="primary">
              <Link to="/admin/instances/$instanceId" params={{ instanceId: instance.instanceId }}>
                {instance.displayName}
              </Link>
            </StudioTableValueAction>
            <div className="text-xs text-muted-foreground">{instance.instanceId}</div>
          </div>
        ),
        sortable: true,
        sortLabel: t('admin.instances.table.headerName'),
        sortValue: (instance) => instance.displayName.toLowerCase(),
      },
      {
        id: 'primaryHostname',
        header: t('admin.instances.table.headerHost'),
        cell: (instance) => (
          <div>
            <PrimaryHostnameCell instance={instance} />
            <div className="text-xs text-muted-foreground">{instance.parentDomain}</div>
          </div>
        ),
        sortable: true,
        sortLabel: t('admin.instances.table.headerHost'),
        sortValue: (instance) => instance.primaryHostname.toLowerCase(),
      },
      {
        id: 'status',
        header: t('admin.instances.table.headerStatus'),
        cell: (instance) => <InstanceStatusCell instance={instance} />,
        sortable: true,
        sortLabel: t('admin.instances.table.headerStatus'),
        sortValue: (instance) => instance.status,
      },
      {
        id: 'mainserver',
        header: t('admin.instances.mainserver.title'),
        cell: (instance) => {
          if (instance.status !== 'active') return null;
          const status = mainserverLoading
            ? 'loading'
            : mainserverEntries.get(instance.instanceId)?.status;
          return status ? (
            <Badge variant="outline">{t(`admin.instances.mainserver.status.${status}`)}</Badge>
          ) : null;
        },
      },
      {
        id: 'attention',
        header: t('admin.instances.table.attention'),
        cell: (instance) =>
          t(
            instance.latestProvisioningRun?.status === 'failed' || instance.status === 'failed'
              ? 'admin.instances.table.failedRun'
              : instance.latestProvisioningRun?.status === 'provisioning' ||
                  instance.latestProvisioningRun?.status === 'requested'
                ? 'admin.instances.table.runningRun'
                : 'admin.instances.table.notVerified'
          ),
      },
    ],
    [instancesApi.instances, mainserverEntries, mainserverLoading]
  );

  return (
    <section className="space-y-5" aria-busy={instancesApi.isLoading}>
      <StudioListPageTemplate
        title={t('admin.instances.page.title')}
        description={t('admin.instances.page.subtitle')}
        primaryAction={{
          label: t('admin.instances.actions.create'),
          render: (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setAuditExpanded(true);
                  void instancesApi.refreshInstancesAudit();
                }}
                disabled={instancesApi.auditLoading}
              >
                {instancesApi.auditLoading
                  ? t('admin.instances.audit.loadingAll')
                  : t('admin.instances.audit.runAll')}
              </Button>
              <Button asChild>
                <Link to="/admin/instances/new">{t('admin.instances.actions.create')}</Link>
              </Button>
            </div>
          ),
        }}
      >
        <StudioDataTable
          ariaLabel={t('admin.instances.table.ariaLabel')}
          labels={studioDataTableLabels}
          data={instancesApi.instances}
          columns={instanceColumns}
          sorting={{ mode: 'client', labels: studioDataTableSortingLabels }}
          getRowId={(instance) => instance.instanceId}
          isLoading={instancesApi.isLoading}
          loadingState={t('content.messages.loading')}
          selectionMode="none"
          emptyState={
            <Card
              className="border-none p-0 text-sm text-muted-foreground shadow-none"
              role="status"
            >
              {t('admin.instances.messages.emptyState')}
            </Card>
          }
          toolbarStart={
            <>
              <div className="flex flex-col gap-1 text-xs uppercase tracking-wide text-muted-foreground">
                <Label htmlFor="instances-search">{t('admin.instances.filters.searchLabel')}</Label>
                <Input
                  id="instances-search"
                  placeholder={t('admin.instances.filters.searchPlaceholder')}
                  value={instancesApi.filters.search}
                  onChange={(event) => instancesApi.setSearch(event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1 text-xs uppercase tracking-wide text-muted-foreground">
                <Label htmlFor="instances-status">{t('admin.instances.filters.statusLabel')}</Label>
                <Select
                  id="instances-status"
                  value={instancesApi.filters.status}
                  onChange={(event) =>
                    instancesApi.setStatus(event.target.value as typeof instancesApi.filters.status)
                  }
                >
                  <option value="all">{t('admin.instances.filters.statusAll')}</option>
                  {Object.entries(INSTANCE_STATUS_LABELS).map(([value, labelKey]) => (
                    <option key={value} value={value}>
                      {t(labelKey)}
                    </option>
                  ))}
                </Select>
              </div>
            </>
          }
          rowActions={(instance) => (
            <details className="relative">
              <summary className="cursor-pointer rounded-md border border-border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring">
                {t('admin.instances.actions.more')}
              </summary>
              <StudioActionMenu
                className="mt-2"
                items={[
                  {
                    id: 'suspend',
                    label: t('admin.instances.actions.suspend'),
                    onSelect: () => void instancesApi.suspendInstance(instance.instanceId),
                  },
                  {
                    id: 'archive',
                    label: t('admin.instances.actions.archive'),
                    variant: 'destructive',
                    onSelect: () => void instancesApi.archiveInstance(instance.instanceId),
                  },
                  ...(instance.status === 'archived'
                    ? [
                        {
                          id: 'delete',
                          label: t('admin.instances.actions.delete'),
                          variant: 'destructive' as const,
                          onSelect: () => {
                            instancesApi.clearMutationError();
                            setDeleteConfirmation('');
                            setDeleteTarget(instance);
                          },
                        },
                      ]
                    : []),
                ]}
              />
            </details>
          )}
        />
      </StudioListPageTemplate>

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={() => {
          if (!deleting) {
            setDeleteTarget(null);
            setDeleteConfirmation('');
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('admin.instances.actions.delete')}</DialogTitle>
            <DialogDescription>
              {t('admin.instances.actions.deleteDescription', { instanceId: deleteTargetId })}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void submitDeletion();
            }}
            className="space-y-4"
          >
            <Label htmlFor="instance-delete-confirmation">
              {t('admin.instances.actions.deleteConfirmation', {
                phrase: expectedDeleteConfirmation,
              })}
            </Label>
            <Input
              id="instance-delete-confirmation"
              value={deleteConfirmation}
              disabled={deleting}
              autoComplete="off"
              onChange={(event) => setDeleteConfirmation(event.target.value)}
            />
            {instancesApi.mutationError ? (
              <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
                <AlertDescription>{getErrorMessage(instancesApi.mutationError)}</AlertDescription>
              </Alert>
            ) : null}
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                disabled={deleting}
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteConfirmation('');
                }}
              >
                {t('admin.instances.actions.cancelDelete')}
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={deletionDisabled}
                aria-busy={deleting}
              >
                {t('admin.instances.actions.delete')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {instancesApi.error ? (
        <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
          <AlertDescription className="flex flex-col gap-3">
            <span>{getErrorMessage(instancesApi.error)}</span>
            <IamRuntimeDiagnosticDetails error={instancesApi.error} />
          </AlertDescription>
        </Alert>
      ) : null}
      {mainserverLoadError ? (
        <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
          <AlertDescription>{t('admin.instances.mainserver.error')}</AlertDescription>
        </Alert>
      ) : null}

      {instancesApi.mutationError ? (
        <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
          <AlertDescription className="flex flex-col gap-3">
            <span>{getErrorMessage(instancesApi.mutationError)}</span>
            <IamRuntimeDiagnosticDetails error={instancesApi.mutationError} />
          </AlertDescription>
        </Alert>
      ) : null}

      {instancesApi.instancesAuditRun || auditExpanded ? (
        <details
          open={auditExpanded}
          onToggle={(event) => setAuditExpanded(event.currentTarget.open)}
        >
          <summary className="cursor-pointer font-medium">
            {t('admin.instances.audit.overviewTitle')}
          </summary>
          <InstanceAuditRunSection
            title={t('admin.instances.audit.overviewTitle')}
            subtitle={t('admin.instances.audit.overviewSubtitle')}
            emptyMessage={t('admin.instances.audit.overviewEmpty')}
            refreshLabel={t('admin.instances.audit.runAll')}
            loadingLabel={t('admin.instances.audit.loadingAll')}
            auditRun={instancesApi.instancesAuditRun}
            auditLoading={instancesApi.auditLoading}
            onRefresh={() => instancesApi.refreshInstancesAudit()}
          />
        </details>
      ) : null}
    </section>
  );
};
