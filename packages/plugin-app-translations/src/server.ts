/** Local lifecycle handler. The host injects status only, never provider secrets. */
import type { PluginJobExecutionHandler, PluginJobHandlerContext } from '@sva/plugin-sdk';
import { APP_TRANSLATIONS_LIFECYCLE_JOB, APP_TRANSLATIONS_CATALOG_JOB } from './descriptor.js';

export type AppTranslationsLocalRuntime = {
  readonly translateCatalog?: PluginJobExecutionHandler;
  readonly reconcileServiceBinding: (
    context: PluginJobHandlerContext,
    reportFailure: (reasonCode: string) => void
  ) => Promise<boolean>;
  readonly canSynchronizeNews?: (instanceId: string) => boolean;
  readonly synchronizeNews?: (context: PluginJobHandlerContext) => Promise<boolean>;
  readonly readLocalReadiness: (instanceId: string) => Promise<{
    readonly schemaReady: boolean;
    readonly providerConfigured: boolean;
    readonly serviceConfigured: boolean;
  }>;
};

const terminalSetupErrors = new Set([
  'mainserver_setup_credentials_missing',
  'mainserver_setup_actor_forbidden',
]);

const readTerminalSetupError = (error: unknown): string | undefined =>
  error instanceof Error && terminalSetupErrors.has(error.message) ? error.message : undefined;

const isPersonalSetup = (context: PluginJobHandlerContext): boolean =>
  context.job.inputPayload?.usePersonalMainserverCredentials === true;

const confirmPersonalReactivationPolicy = async (
  synchronize: AppTranslationsLocalRuntime['synchronizeNews'],
  context: PluginJobHandlerContext,
  reconciled: boolean | undefined
): Promise<true> => {
  if (!synchronize || !reconciled || !(await synchronize(context))) {
    throw new Error('mainserver_translation_policy_not_confirmed');
  }
  return true;
};

const isSetupError = (reasonCode: string | undefined): reasonCode is string =>
  reasonCode !== undefined &&
  (terminalSetupErrors.has(reasonCode) ||
    reasonCode === 'mainserver_setup_credentials_unavailable');

const confirmConfiguredNewsPolicy = async (
  synchronize: AppTranslationsLocalRuntime['synchronizeNews'],
  context: PluginJobHandlerContext,
  reconciled: boolean | undefined,
  hasBinding: boolean,
  reasonCode: string | undefined
): Promise<boolean> => {
  if (!synchronize) return reconciled ?? hasBinding;
  if (reconciled === false && (hasBinding || reasonCode === 'mainserver_identity_unavailable'))
    throw new Error('mainserver_identity_unavailable');
  if (reconciled || context.tenantLifecycle?.operation === 'suspend') return synchronize(context);
  return reconciled ?? hasBinding;
};

const confirmNewsPolicy = async (
  synchronize: AppTranslationsLocalRuntime['synchronizeNews'],
  context: PluginJobHandlerContext,
  reconciled: boolean | undefined,
  hasBinding: boolean,
  reasonCode: string | undefined
): Promise<boolean> => {
  try {
    if (isSetupError(reasonCode)) throw new Error(reasonCode);
    if (isPersonalSetup(context) && context.tenantLifecycle?.operation === 'reactivate') {
      return await confirmPersonalReactivationPolicy(synchronize, context, reconciled);
    }
    return await confirmConfiguredNewsPolicy(
      synchronize,
      context,
      reconciled,
      hasBinding,
      reasonCode
    );
  } catch (error) {
    const setupError = readTerminalSetupError(error);
    const operation = context.tenantLifecycle?.operation;
    if (
      (operation === 'reconcile' || (operation === 'provision' && !hasBinding)) &&
      !isPersonalSetup(context) &&
      setupError === 'mainserver_setup_credentials_missing'
    )
      return false;
    throw Object.assign(new Error('mainserver_translation_policy_not_confirmed'), {
      cause: {
        code: 'app-translations.mainserver-policy-not-confirmed',
        messageKey: 'appTranslations.readiness.serviceMissing',
        reasonCode: reasonCode ?? setupError ?? 'policy_sync_failed',
        retry: { kind: setupError ? 'terminal' : 'retryable' },
      },
    });
  }
};

export const createPluginJobExecutionHandlers = (
  runtime: AppTranslationsLocalRuntime
): Readonly<Record<string, PluginJobExecutionHandler>> => ({
  [APP_TRANSLATIONS_CATALOG_JOB]: async (context) => {
    if (!runtime.translateCatalog)
      throw Object.assign(new Error('catalog_unavailable'), {
        cause: { retry: { kind: 'terminal' } },
      });
    return runtime.translateCatalog(context);
  },
  [APP_TRANSLATIONS_LIFECYCLE_JOB]: async (context) => {
    const operation = context.tenantLifecycle?.operation;
    if (
      !context.job.instanceId ||
      !operation ||
      !['provision', 'reconcile', 'readiness', 'suspend', 'reactivate'].includes(operation)
    ) {
      throw Object.assign(new Error('app_translations_invalid_lifecycle_context'), {
        cause: {
          code: 'app-translations.invalid-lifecycle-context',
          messageKey: 'appTranslations.readiness.invalidContext',
          retry: { kind: 'terminal' },
        },
      });
    }
    await context.throwIfCancellationRequested();
    let reasonCode: string | undefined;
    const reconciled = ['provision', 'reconcile', 'reactivate'].includes(operation)
      ? await runtime.reconcileServiceBinding(context, (code) => {
          reasonCode = code;
        })
      : undefined;
    await context.throwIfCancellationRequested();
    const status = await runtime.readLocalReadiness(context.job.instanceId);
    const serviceConfigured = await confirmNewsPolicy(
      runtime.canSynchronizeNews?.(context.job.instanceId) === false
        ? undefined
        : runtime.synchronizeNews,
      context,
      reconciled,
      status.serviceConfigured,
      reasonCode
    );
    await context.throwIfCancellationRequested();
    return {
      resultPayload: { plugin: { localOnly: true } },
      tenantLifecycle: {
        revision: `local-v2:${Number(status.schemaReady)}:${Number(status.providerConfigured)}:${Number(serviceConfigured)}`,
        checks: [
          { checkId: 'app-translations.schema', status: status.schemaReady ? 'ready' : 'blocked' },
          {
            checkId: 'app-translations.provider',
            status: status.providerConfigured ? 'ready' : 'degraded',
          },
          {
            checkId: 'app-translations.service',
            status: serviceConfigured ? 'ready' : 'degraded',
            ...(!serviceConfigured
              ? { messageKey: 'appTranslations.readiness.serviceMissing' }
              : {}),
          },
        ],
      },
    };
  },
});
