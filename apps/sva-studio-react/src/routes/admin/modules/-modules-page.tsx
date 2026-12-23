import React from 'react';
import type { PackageSearch } from '@sva/routing/route-search';
import { Select } from '@sva/studio-ui-react';

import { Card } from '../../../components/ui/card';
import { usePluginTenantReadiness } from '../../../hooks/use-plugin-tenant-readiness';
import { useInstances } from '../../../hooks/use-instances';
import { t } from '../../../i18n';
import { hasInterfacesAccess, hasSystemAdminRole } from '../../../lib/iam-admin-access';
import { studioModuleIamContracts } from '../../../lib/plugins';
import { useEffectiveAuth } from '../../../providers/effective-access-provider';
import { PluginReadinessCard } from '../instances/-instance-plugin-readiness-card';
import { InstanceModulesWorkspace } from './-instance-modules-workspace';
import { PackageCatalog } from './-package-catalog';

const TenantModulesPage = ({
  assignedModules,
  translationReadinessInstanceId,
  allowReactivation,
}: {
  readonly assignedModules: readonly string[];
  readonly translationReadinessInstanceId: string;
  readonly allowReactivation: boolean;
}) => {
  const pluginReadiness = usePluginTenantReadiness(translationReadinessInstanceId);
  const assignedModuleIds = new Set(assignedModules);
  const availableModuleIds = new Set(studioModuleIamContracts.map((module) => module.moduleId));
  const unavailableModuleIds = [...assignedModuleIds].filter(
    (moduleId) => !availableModuleIds.has(moduleId)
  );

  return (
    <section className="space-y-5">
      {unavailableModuleIds.length ? (
        <Card className="space-y-2 p-4">
          <h2 className="font-semibold">
            {t('admin.instances.instanceModules.detail.status.unavailable')}
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {unavailableModuleIds.map((moduleId) => (
              <li key={moduleId}>{moduleId}</li>
            ))}
          </ul>
        </Card>
      ) : null}
      {translationReadinessInstanceId &&
      (pluginReadiness.items.length > 0 || pluginReadiness.error) ? (
        <PluginReadinessCard
          plugins={pluginReadiness.items}
          isLoading={pluginReadiness.isLoading}
          activeAction={pluginReadiness.activeAction}
          error={pluginReadiness.error}
          onRepair={pluginReadiness.startRepair}
          allowReactivation={allowReactivation}
        />
      ) : null}
    </section>
  );
};

type ModulesPageProps = Readonly<{
  search: PackageSearch;
  onSearch: (search: PackageSearch) => void;
}>;

const AdminModulesPage = ({ search, onSearch }: ModulesPageProps) => {
  const instancesApi = useInstances();
  const { loadInstance } = instancesApi;
  const selectedInstanceId = search.instance ?? '';
  const pluginReadiness = usePluginTenantReadiness(selectedInstanceId);

  React.useEffect(() => {
    if (!selectedInstanceId) {
      return;
    }

    void loadInstance(selectedInstanceId);
  }, [loadInstance, selectedInstanceId]);

  const selectedInstance =
    instancesApi.selectedInstance?.instanceId === selectedInstanceId
      ? instancesApi.selectedInstance
      : null;

  return (
    <section
      className="space-y-5"
      aria-busy={instancesApi.isLoading || instancesApi.detailLoading || instancesApi.statusLoading}
    >
      <PackageCatalog
        search={search}
        onSearch={onSearch}
        assignedModules={selectedInstance?.assignedModules}
        instanceControl={
          <div className="space-y-2">
            <div className="space-y-1">
              <label htmlFor="modules-instance" className="font-medium text-foreground">
                {t('admin.instances.instanceModules.instanceSelect.label')}
              </label>
              <p className="text-sm text-muted-foreground">
                {t('admin.instances.instanceModules.instanceSelect.hint')}
              </p>
            </div>
            <Select
              id="modules-instance"
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={selectedInstanceId}
              onChange={(event) =>
                onSearch({
                  ...search,
                  activation: undefined,
                  instance: event.target.value || undefined,
                })
              }
            >
              <option value="">
                {t('admin.instances.instanceModules.instanceSelect.placeholder')}
              </option>
              {instancesApi.instances.map((instance) => (
                <option key={instance.instanceId} value={instance.instanceId}>
                  {instance.displayName} ({instance.instanceId})
                </option>
              ))}
            </Select>
            {selectedInstance ? (
              <a href="#instance-package-assignments" className="text-sm text-primary underline">
                {t('admin.instances.instanceModules.title')}
              </a>
            ) : null}
          </div>
        }
      />
      <header id="instance-package-assignments" className="space-y-2">
        <h2 className="text-lg font-semibold">{t('admin.instances.instanceModules.title')}</h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          {t('admin.instances.instanceModules.subtitle')}
        </p>
      </header>

      <InstanceModulesWorkspace
        selectedInstance={selectedInstance}
        pluginReadiness={pluginReadiness}
        statusLoading={instancesApi.statusLoading}
        mutationError={instancesApi.mutationError}
        emptyState={t('admin.instances.instanceModules.empty')}
        onAssignModule={async (instanceId, moduleId) => {
          const result = await instancesApi.assignModule(instanceId, moduleId);
          if (result) await pluginReadiness.refresh();
          return result;
        }}
        onRevokeModule={async (instanceId, moduleId) => {
          const result = await instancesApi.revokeModule(instanceId, moduleId);
          if (result) await pluginReadiness.refresh();
          return result;
        }}
        onSeedIamBaseline={instancesApi.seedIamBaseline}
        onBootstrapAdminStructure={instancesApi.bootstrapAdminStructure}
      />
    </section>
  );
};

export const ModulesPage = ({ search, onSearch }: ModulesPageProps) => {
  const { user } = useEffectiveAuth();
  return user?.instanceId ? (
    <div className="space-y-5">
      <PackageCatalog
        search={search}
        onSearch={onSearch}
        assignedModules={user.assignedModules ?? []}
      />
      <TenantModulesPage
        assignedModules={user.assignedModules ?? []}
        translationReadinessInstanceId={hasInterfacesAccess(user) ? user.instanceId : ''}
        allowReactivation={hasSystemAdminRole(user)}
      />
    </div>
  ) : (
    <AdminModulesPage search={search} onSearch={onSearch} />
  );
};
