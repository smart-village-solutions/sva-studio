import { Link } from '@tanstack/react-router';
import type { IamGroupDetail as IamAdminGroupDetail } from '@sva/iam-core';

import React from 'react';

import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { StudioFilterSurface } from '../../../components/StudioFilterSurface';
import { IamRuntimeDiagnosticDetails } from '../../../components/iam-runtime-diagnostic-details';
import { StudioTableSurface } from '../../../components/StudioTableSurface';
import { Alert, AlertDescription } from '../../../components/ui/alert';
import { Badge } from '../../../components/ui/badge';
import {
  Button,
  StudioDataTable,
  StudioEmptyState,
  StudioListPageTemplate,
  StudioStatusBadge,
  StudioTableValueAction,
  type StudioColumnDef,
} from '@sva/studio-ui-react';
import {
  createStudioDataTableLabels,
  createStudioDataTableSortingLabels,
} from '../../../components/studio-data-table-labels';
import { Input } from '../../../components/ui/input';
import { Label } from '../../../components/ui/label';
import { useGroups } from '../../../hooks/use-groups';
import { isIamAccessAllowed, useIamResourceAccess } from '../../../hooks/use-iam-resource-access';
import { useRoles } from '../../../hooks/use-roles';
import { t } from '../../../i18n';
import { useAuth } from '../../../providers/auth-provider';
import { groupErrorMessage } from './-group-shared';

type SortDirection = 'asc' | 'desc';

const roleCountLabel = (count: number) =>
  count === 1
    ? t('admin.groups.labels.roleCountOne')
    : t('admin.groups.labels.roleCountOther', { count: String(count) });

const memberCountLabel = (count: number) =>
  count === 1
    ? t('admin.groups.labels.memberCountOne')
    : t('admin.groups.labels.memberCountOther', { count: String(count) });

export const GroupsPage = () => {
  const { user } = useAuth();
  const groupsApi = useGroups();
  const rolesApi = useRoles();
  const access = useIamResourceAccess('group');
  const canCreateGroups = isIamAccessAllowed(access.create);
  const canDeleteGroups = isIamAccessAllowed(access.delete);
  const hasInstanceContext = Boolean(user?.instanceId);

  const [search, setSearch] = React.useState('');
  const [sortDirection, setSortDirection] = React.useState<SortDirection>('asc');
  const [deleteGroupId, setDeleteGroupId] = React.useState<string | null>(null);
  const [detailByGroupId, setDetailByGroupId] = React.useState<Record<string, IamAdminGroupDetail>>(
    {}
  );

  const roleNameById = React.useMemo(
    () => new Map(rolesApi.roles.map((role) => [role.id, role.roleName])),
    [rolesApi.roles]
  );

  const filteredGroups = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    const result = groupsApi.groups.filter((group) => {
      const detail = detailByGroupId[group.id];
      const roleNames = (detail?.assignedRoleIds ?? []).map(
        (roleId) => roleNameById.get(roleId) ?? roleId
      );

      if (!query) {
        return true;
      }

      return (
        group.groupKey.toLowerCase().includes(query) ||
        group.displayName.toLowerCase().includes(query) ||
        group.description?.toLowerCase().includes(query) ||
        roleNames.some((roleName) => roleName.toLowerCase().includes(query))
      );
    });

    result.sort((left, right) => {
      const compare = left.displayName.localeCompare(right.displayName);
      return sortDirection === 'asc' ? compare : compare * -1;
    });

    return result;
  }, [detailByGroupId, groupsApi.groups, roleNameById, search, sortDirection]);

  React.useEffect(() => {
    if (groupsApi.groups.length === 0) {
      setDetailByGroupId((current) => (Object.keys(current).length === 0 ? current : {}));
      return;
    }

    let active = true;
    const missingIds = groupsApi.groups
      .map((group) => group.id)
      .filter((groupId) => detailByGroupId[groupId] === undefined);

    if (missingIds.length === 0) {
      return;
    }

    void Promise.all(
      missingIds.map(async (groupId) => {
        const detail = await groupsApi.loadGroupDetail(groupId);
        return detail ? [groupId, detail] : null;
      })
    ).then((entries) => {
      if (!active) {
        return;
      }

      const nextEntries = entries.filter(
        (entry): entry is [string, IamAdminGroupDetail] => entry !== null
      );
      if (nextEntries.length === 0) {
        return;
      }

      setDetailByGroupId((current) => {
        const next = { ...current };
        for (const [groupId, detail] of nextEntries) {
          next[groupId] = detail;
        }
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [detailByGroupId, groupsApi.groups, groupsApi.loadGroupDetail]);

  const onDelete = async () => {
    if (!deleteGroupId) {
      return;
    }

    const deleted = await groupsApi.deleteGroup(deleteGroupId);
    if (!deleted) {
      return;
    }

    setDetailByGroupId((current) => {
      const next = { ...current };
      delete next[deleteGroupId];
      return next;
    });
    setDeleteGroupId(null);
  };

  const columns: readonly StudioColumnDef<(typeof filteredGroups)[number]>[] = [
    {
      id: 'name',
      header: t('admin.groups.table.headerName'),
      sortable: true,
      sortLabel: t('admin.groups.table.headerName'),
      sortValue: (group) => group.displayName,
      cell: (group) => (
        <div className="space-y-1">
          <StudioTableValueAction asChild emphasis="primary">
            <Link to="/admin/groups/$groupId" params={{ groupId: group.id }}>
              {group.displayName}
            </Link>
          </StudioTableValueAction>
          <div className="text-xs text-muted-foreground">{group.groupKey}</div>
          <div className="text-xs text-muted-foreground">
            {group.description?.trim() || t('admin.groups.labels.noDescription')}
          </div>
        </div>
      ),
    },
    { id: 'type', header: t('admin.groups.table.headerType'), cell: (group) => group.groupType },
    {
      id: 'roles',
      header: t('admin.groups.table.headerRoles'),
      cell: (group) => {
        const labels = (detailByGroupId[group.id]?.assignedRoleIds ?? [])
          .map((roleId) => roleNameById.get(roleId))
          .filter((name): name is string => Boolean(name));
        return labels.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {labels.map((label, index) => (
              <Badge key={`${index}-${label}`} variant="outline">
                {label}
              </Badge>
            ))}
          </div>
        ) : (
          roleCountLabel(group.roleCount)
        );
      },
    },
    {
      id: 'members',
      header: t('admin.groups.table.headerMemberCount'),
      cell: (group) => memberCountLabel(group.memberCount),
    },
    {
      id: 'status',
      header: t('admin.groups.table.headerStatus'),
      cell: (group) => (
        <StudioStatusBadge tone={group.isActive ? 'success' : 'neutral'}>
          {t(group.isActive ? 'admin.groups.labels.active' : 'admin.groups.labels.inactive')}
        </StudioStatusBadge>
      ),
    },
  ];

  return (
    <section className="space-y-5" aria-busy={groupsApi.isLoading}>
      <StudioListPageTemplate
        title={t('admin.groups.page.title')}
        description={t('admin.groups.page.subtitle')}
        primaryAction={
          canCreateGroups
            ? {
                label: t('admin.groups.actions.create'),
                render: (
                  <Button asChild>
                    <Link to="/admin/groups/new">{t('admin.groups.actions.create')}</Link>
                  </Button>
                ),
              }
            : undefined
        }
      >
        <StudioFilterSurface role="search">
          <div className="flex flex-col gap-1 text-xs uppercase tracking-wide text-muted-foreground">
            <Label htmlFor="groups-search">{t('admin.groups.filters.searchLabel')}</Label>
            <Input
              id="groups-search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('admin.groups.filters.searchPlaceholder')}
            />
          </div>
        </StudioFilterSurface>

        {!hasInstanceContext ? (
          <Alert>
            <AlertDescription>
              {t('admin.groups.messages.instanceContextRequired')}
            </AlertDescription>
          </Alert>
        ) : null}

        {hasInstanceContext && groupsApi.error ? (
          <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
            <AlertDescription className="flex flex-col gap-3">
              <span>{groupErrorMessage(groupsApi.error, 'admin.groups.messages.error')}</span>
              <IamRuntimeDiagnosticDetails error={groupsApi.error} />
              <div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => void groupsApi.refetch()}
                >
                  {t('admin.groups.actions.retry')}
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        ) : null}

        {hasInstanceContext ? (
          <StudioTableSurface>
            <StudioDataTable
              ariaLabel={t('admin.groups.table.ariaLabel')}
              caption={t('admin.groups.table.caption')}
              labels={createStudioDataTableLabels()}
              data={filteredGroups}
              columns={columns}
              getRowId={(group) => group.id}
              isLoading={groupsApi.isLoading}
              sorting={{
                mode: 'external',
                state: [{ id: 'name', desc: sortDirection === 'desc' }],
                labels: createStudioDataTableSortingLabels(),
                onChange: (sorting) => setSortDirection(sorting[0]?.desc ? 'desc' : 'asc'),
              }}
              emptyState={
                groupsApi.error ? null : (
                  <StudioEmptyState>{t('admin.groups.messages.emptyState')}</StudioEmptyState>
                )
              }
              rowActions={
                canDeleteGroups
                  ? (group) => (
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        onClick={() => setDeleteGroupId(group.id)}
                      >
                        {t('admin.groups.actions.delete')}
                      </Button>
                    )
                  : undefined
              }
            />
          </StudioTableSurface>
        ) : null}
      </StudioListPageTemplate>
      <ConfirmDialog
        open={canDeleteGroups && Boolean(deleteGroupId)}
        title={t('admin.groups.confirm.deleteTitle')}
        description={t('admin.groups.confirm.deleteDescription')}
        confirmLabel={t('admin.groups.actions.delete')}
        cancelLabel={t('account.actions.cancel')}
        onConfirm={() => void onDelete()}
        onCancel={() => setDeleteGroupId(null)}
      />
    </section>
  );
};
