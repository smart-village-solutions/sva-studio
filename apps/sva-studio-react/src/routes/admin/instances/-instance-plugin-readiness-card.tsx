import type {
  PluginTenantLifecycleOperation,
  PluginTenantReadinessReadModel,
  PluginTenantReadinessStatus,
} from '@sva/plugin-sdk';
import { Button, StudioDetailCard } from '@sva/studio-ui-react';
import { Link } from '@tanstack/react-router';

import { Alert, AlertDescription } from '../../../components/ui/alert';
import { Badge } from '../../../components/ui/badge';
import { Card } from '../../../components/ui/card';
import { t } from '../../../i18n';
import type { IamHttpError } from '../../../lib/iam-api';
import { resolveStudioPluginOwnedMessage } from '../../../lib/plugins';

const statusVariants = {
  pending: 'outline',
  ready: 'secondary',
  degraded: 'outline',
  blocked: 'destructive',
} as const;

const statusLabels: Record<PluginTenantReadinessStatus, string> = {
  pending: 'admin.instances.pluginReadiness.status.pending',
  ready: 'admin.instances.pluginReadiness.status.ready',
  degraded: 'admin.instances.pluginReadiness.status.degraded',
  blocked: 'admin.instances.pluginReadiness.status.blocked',
};

const policyLabels = {
  optional: 'admin.instances.pluginReadiness.policy.optional',
  automatic: 'admin.instances.pluginReadiness.policy.automatic',
  required: 'admin.instances.pluginReadiness.policy.required',
} as const;

type PluginTenantLifecycleRepairOperation = Exclude<PluginTenantLifecycleOperation, 'readiness'>;

const operationLabels: Record<PluginTenantLifecycleRepairOperation, string> = {
  provision: 'admin.instances.pluginReadiness.operation.provision',
  reconcile: 'admin.instances.pluginReadiness.operation.reconcile',
  suspend: 'admin.instances.pluginReadiness.operation.suspend',
  reactivate: 'admin.instances.pluginReadiness.operation.reactivate',
};

const uniqueRepairOperations = (
  plugin: PluginTenantReadinessReadModel
): readonly PluginTenantLifecycleRepairOperation[] => {
  if (plugin.pluginId === 'app-translations' && plugin.accessState === 'suspended')
    return plugin.activeJobId ? [] : ['reactivate'];

  const hasUnfinishedGeneration = plugin.completedGeneration < plugin.desiredGeneration;
  const terminalFailure = plugin.error?.retryKind === 'terminal';
  const repairableChecks =
    !plugin.activeJobId &&
    (terminalFailure || (plugin.status !== 'ready' && hasUnfinishedGeneration))
      ? plugin.checks
      : plugin.checks.filter((check) => check.status !== 'ready');
  return [
    ...new Set(
      repairableChecks.flatMap((check) => (check.repairOperation ? [check.repairOperation] : []))
    ),
  ];
};

const technicalErrorCodePattern = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}$/;

const resolveReadinessMessage = (pluginId: string, key: string | undefined): string | undefined => {
  const message = resolveStudioPluginOwnedMessage(pluginId, key);
  return message === key ? undefined : message;
};

const PluginLifecycleErrorNotice = ({
  plugin,
}: {
  readonly plugin: PluginTenantReadinessReadModel;
}) => {
  // A pending generation re-runs the lifecycle; its predecessor's error is no longer current.
  if (!plugin.error || (plugin.status !== 'blocked' && plugin.status !== 'degraded')) return null;
  const message =
    resolveReadinessMessage(plugin.pluginId, plugin.error.messageKey) ??
    t('admin.instances.pluginReadiness.lifecycleError.fallback');
  return (
    <Alert
      role="status"
      className={
        plugin.status === 'blocked'
          ? 'border-destructive/40 bg-destructive/10 text-destructive'
          : 'border-border bg-muted text-foreground'
      }
    >
      <AlertDescription className="space-y-1">
        <p>{message}</p>
        {technicalErrorCodePattern.test(plugin.error.code) ? (
          <p className="text-xs">
            {t('admin.instances.pluginReadiness.lifecycleError.code', { code: plugin.error.code })}
          </p>
        ) : null}
      </AlertDescription>
    </Alert>
  );
};

type PluginReadinessCardProps = {
  readonly packageName?: string;
  readonly plugins: readonly PluginTenantReadinessReadModel[];
  readonly isLoading: boolean;
  readonly activeAction: string | null;
  readonly error: IamHttpError | null;
  readonly allowReactivation?: boolean;
  readonly onRepair: (
    pluginId: string,
    operation: PluginTenantLifecycleOperation
  ) => Promise<unknown>;
};

export const PluginReadinessCard = ({
  packageName,
  plugins,
  isLoading,
  activeAction,
  error,
  allowReactivation = true,
  onRepair,
}: PluginReadinessCardProps) => {
  const content = (
    <>
      {error ? (
        <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
          <AlertDescription>
            {t('admin.instances.pluginReadiness.error', { message: error.message })}
          </AlertDescription>
        </Alert>
      ) : null}

      {isLoading && plugins.length === 0 ? (
        <p className="text-sm text-muted-foreground" role="status">
          {t('admin.instances.pluginReadiness.loading')}
        </p>
      ) : null}

      {!isLoading && plugins.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t(
            packageName
              ? 'admin.instances.pluginReadiness.packageEmpty'
              : 'admin.instances.pluginReadiness.empty'
          )}
        </p>
      ) : null}

      <div className="space-y-3">
        {plugins.map((plugin) => {
          const repairOperations = uniqueRepairOperations(plugin).filter(
            (operation) => operation !== 'reactivate' || allowReactivation
          );
          return (
            <section
              key={plugin.pluginId}
              aria-label={packageName}
              aria-labelledby={packageName ? undefined : `plugin-readiness-${plugin.pluginId}`}
              className={
                packageName ? 'space-y-3' : 'space-y-3 rounded-md border border-border p-3'
              }
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  {!packageName ? (
                    <h3 id={`plugin-readiness-${plugin.pluginId}`} className="font-medium">
                      {plugin.pluginId}
                    </h3>
                  ) : null}
                  <p className="text-xs text-muted-foreground">
                    {t('admin.instances.pluginReadiness.policy.label', {
                      policy: t(policyLabels[plugin.activationPolicy]),
                    })}
                  </p>
                </div>
                <Badge variant={statusVariants[plugin.status]}>
                  {t(statusLabels[plugin.status])}
                </Badge>
              </div>

              <PluginLifecycleErrorNotice plugin={plugin} />

              <ul className="space-y-2">
                {plugin.checks.map((check) => (
                  <li
                    key={check.checkId}
                    className="flex items-start justify-between gap-3 text-sm"
                  >
                    <div>
                      <p className="text-foreground">{t(check.titleKey)}</p>
                      {check.messageKey ? (
                        <p className="text-xs text-muted-foreground">
                          {resolveReadinessMessage(plugin.pluginId, check.messageKey) ??
                            t('admin.instances.pluginReadiness.checkMessageUnavailable')}
                        </p>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {t(statusLabels[check.status])}
                    </span>
                  </li>
                ))}
              </ul>

              {plugin.activeJobId || repairOperations.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {plugin.activeJobId ? (
                    <Button asChild variant="secondary" size="sm">
                      <Link
                        to="/monitoring/jobs/$jobId"
                        params={{ jobId: plugin.activeJobId }}
                        aria-label={t('admin.instances.pluginReadiness.activeJobAriaLabel', {
                          pluginId: packageName ?? plugin.pluginId,
                        })}
                      >
                        {t('admin.instances.pluginReadiness.activeJob')}
                      </Link>
                    </Button>
                  ) : null}
                  {repairOperations.map((operation) => {
                    const action = `${plugin.pluginId}:${operation}`;
                    return (
                      <Button
                        key={operation}
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={activeAction !== null || Boolean(plugin.activeJobId)}
                        onClick={() => void onRepair(plugin.pluginId, operation)}
                        aria-label={t('admin.instances.pluginReadiness.repairAriaLabel', {
                          pluginId: packageName ?? plugin.pluginId,
                          operation: t(operationLabels[operation]),
                        })}
                      >
                        {activeAction === action
                          ? t('admin.instances.pluginReadiness.repairRunning')
                          : t('admin.instances.pluginReadiness.repair')}
                      </Button>
                    );
                  })}
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
    </>
  );

  if (packageName) {
    return (
      <StudioDetailCard
        title={t('admin.instances.pluginReadiness.packageTitle')}
        className="max-w-3xl"
      >
        {content}
      </StudioDetailCard>
    );
  }

  return (
    <Card className="space-y-4 p-4">
      <div className="space-y-1">
        <h2 className="font-medium text-foreground">
          {t('admin.instances.pluginReadiness.title')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t('admin.instances.pluginReadiness.subtitle')}
        </p>
      </div>
      {content}
    </Card>
  );
};
