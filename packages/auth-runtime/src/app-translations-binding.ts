import {
  compareUtf16CodeUnits,
  APP_TRANSLATION_MAX_LOCALES,
  isAppTranslationLocale,
  isValidInstanceId,
  type ExternalInterfaceRecord,
} from '@sva/core';
import {
  loadDefaultExternalInterfaceRecord,
  saveMainserverTranslationServiceBinding,
} from '@sva/data-repositories/server';
import { z } from 'zod';
import type { StudioJobExecutionHandlerContext } from './plugin-operations/types.js';
import { normalizePublicUpstreamUrl } from './upstream-url-validation.js';
import { AppTranslationSetupError } from './app-translations-setup-credentials.js';
import { readActiveScope, requestServiceSetup } from './app-translations-binding-setup.js';
import {
  loadTranslationProviderRecords,
  resolveTranslationProviders,
} from './app-translations-providers.js';
import { readSsfTranslationConfig, verifySsfTranslationLocales } from './app-translations-ssf.js';
import {
  fetchBindingResponse,
  MainserverIdentityUnavailableError,
  readBoundedJson,
} from './app-translations-binding-response.js';
import {
  appTranslationLanguageNames,
  languageNamesMatch,
} from './app-translations-language-names.js';
const translationPath = '/api/v1/app-translations/translate';
const httpsUrl = z.url().refine((value) => {
  const url = new URL(value);
  return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash;
});
export const translationServiceBindingSchema = z
  .object({
    issuer: httpsUrl,
    audience: z.string().min(1).max(256),
    clientId: z.string().min(1).max(256),
    subject: z.string().min(1).max(256),
  })
  .strict();
const identitySchema = z
  .object({
    schemaVersion: z.literal(1),
    instanceId: z.string().refine(isValidInstanceId),
    studioUrl: httpsUrl,
    binding: translationServiceBindingSchema.extend({
      audience: z.literal('sva-studio-app-translations'),
    }),
  })
  .strict();
const resolveIdentityUrl = (graphqlBaseUrl: string) =>
  normalizePublicUpstreamUrl(
    new URL('/api/v1/app_translations/service_identity', graphqlBaseUrl).toString()
  );

export const readAppTranslationServiceBinding = async (instanceId: string): Promise<boolean> => {
  const connection = await loadDefaultExternalInterfaceRecord(instanceId, 'sva_mainserver');
  return (
    !!connection?.enabled &&
    translationServiceBindingSchema.safeParse(connection.publicConfig.translationService).success
  );
};

const newsSetupSchema = identitySchema.extend({
  newsEnabled: z.boolean(),
  locales: z
    .array(z.string().refine(isAppTranslationLocale))
    .max(APP_TRANSLATION_MAX_LOCALES)
    .optional(),
  languageNames: z.record(z.string(), z.string()).optional(),
  generation: z.number().int().positive(),
});

const readNewsLocales = async (instanceId: string): Promise<string[]> => {
  const { deepL, ssf } = await loadTranslationProviderRecords(instanceId);
  const selection = resolveTranslationProviders(deepL, ssf);
  const pilot = ssf ? null : readSsfTranslationConfig(instanceId);
  const pilotLocales = pilot ? await verifySsfTranslationLocales(pilot) : [];
  return [...new Set([...selection.setup.selectedLocales, ...pilotLocales])].sort(
    compareUtf16CodeUnits
  );
};

const isStudioDevDemo = (instanceId: string | null | undefined): boolean =>
  process.env.SVA_DEPLOYMENT_ENVIRONMENT === 'development' &&
  process.env.SVA_PUBLIC_BASE_URL === 'https://studio-dev.smart-village.app' &&
  instanceId === 'demo';

export const canSynchronizeAppTranslationNews = (instanceId: string | null | undefined): boolean =>
  ['staging', 'production'].includes(process.env.SVA_DEPLOYMENT_ENVIRONMENT ?? '') ||
  isStudioDevDemo(instanceId);

export const synchronizeAppTranslationNews = async (
  context: StudioJobExecutionHandlerContext
): Promise<boolean> => {
  const { instanceId } = context.job;
  const lifecycle = context.tenantLifecycle;
  if (!instanceId || !lifecycle) throw new Error('app_translations_invalid_lifecycle_context');
  const connection = await loadDefaultExternalInterfaceRecord(instanceId, 'sva_mainserver');
  const binding = translationServiceBindingSchema.safeParse(
    connection?.publicConfig.translationService
  );
  if (!connection?.enabled || !binding.success) return false;
  const scope = await readActiveScope(connection, context);
  if (!scope) throw new Error('mainserver_setup_scope_changed');

  const studioUrl = new URL(
    translationPath,
    httpsUrl.parse(process.env.SVA_PUBLIC_BASE_URL)
  ).toString();
  const url = await resolveIdentityUrl(String(connection.publicConfig.graphqlBaseUrl));
  if (!url) throw new Error('mainserver_identity_unavailable');
  const locales = lifecycle.operation === 'suspend' ? [] : await readNewsLocales(instanceId);
  const newsEnabled = locales.length > 0;
  const languageNames = appTranslationLanguageNames(locales);
  const generation = lifecycle.generation;
  const response = await requestServiceSetup(
    connection,
    context,
    url,
    studioUrl,
    scope.primary_hostname,
    { newsEnabled, locales, languageNames, generation, serviceSubject: binding.data.subject }
  );
  const result = newsSetupSchema.parse(await readBoundedJson(response, 20000));
  if (
    result.instanceId !== instanceId ||
    result.studioUrl !== studioUrl ||
    result.generation !== generation ||
    result.newsEnabled !== newsEnabled ||
    JSON.stringify(result.locales ?? (newsEnabled ? ['en'] : [])) !== JSON.stringify(locales) ||
    !languageNamesMatch(languageNames, result.languageNames) ||
    JSON.stringify(result.binding) !== JSON.stringify(binding.data)
  )
    throw new Error('mainserver_translation_policy_not_confirmed');
  return true;
};
const readServiceIdentity = async (
  connection: ExternalInterfaceRecord,
  context: StudioJobExecutionHandlerContext,
  url: string,
  primaryHostname: string,
  isDevDemoScope: boolean
) => {
  let response = await fetchBindingResponse(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
    headers: { Accept: 'application/json' },
  });
  if (
    [404, 503].includes(response.status) &&
    connection.publicConfig.translationService === undefined
  ) {
    const demoDiscoveryUnavailable = response.status === 503 && isDevDemoScope;
    await response.body?.cancel().catch(() => undefined);
    response = await requestServiceSetup(
      connection,
      context,
      url,
      isDevDemoScope
        ? `https://studio-dev.smart-village.app${translationPath}`
        : `https://${primaryHostname}${translationPath}`,
      primaryHostname
    );
    // A regular setup cannot replace the existing Staging destination.
    // Retry discovery so the managed handover can confirm the old identity first.
    if (demoDiscoveryUnavailable && response.status === 409) {
      await response.body?.cancel().catch(() => undefined);
      throw new MainserverIdentityUnavailableError();
    }
  }
  return identitySchema.parse(await readBoundedJson(response));
};

const matchesIdentityDestination = (
  identity: z.infer<typeof identitySchema>,
  instanceId: string,
  primaryHostname: string,
  isDevDemoScope: boolean
): boolean => {
  const destinations = [`https://${primaryHostname}${translationPath}`];
  const publicBase = httpsUrl.safeParse(process.env.SVA_PUBLIC_BASE_URL);
  if (publicBase.success) destinations.push(new URL(translationPath, publicBase.data).toString());
  if (isDevDemoScope)
    destinations.push(`https://studio-staging.smart-village.app${translationPath}`);
  return identity.instanceId === instanceId && destinations.includes(identity.studioUrl);
};

const reportBindingResult =
  (reportFailure?: (reasonCode: string) => void) =>
  (reasonCode: string, accepted = false): boolean => {
    if (!accepted) reportFailure?.(reasonCode);
    return accepted;
  };
const readBindingFailureReason = (error: unknown, retryUnavailable: boolean): string => {
  if (retryUnavailable && error instanceof MainserverIdentityUnavailableError)
    return 'mainserver_identity_unavailable';
  return error instanceof AppTranslationSetupError ? error.message : 'identity_reconcile_failed';
};
/** Only the root-managed upstream is trusted; incoming requests never enroll identities. */
export const reconcileAppTranslationServiceBinding = async (
  context: StudioJobExecutionHandlerContext,
  reportFailure?: (reasonCode: string) => void
): Promise<boolean> => {
  const instanceId = context.job.instanceId;
  const lifecycle = context.tenantLifecycle;
  if (
    !instanceId ||
    !lifecycle ||
    !['provision', 'reconcile', 'reactivate'].includes(lifecycle.operation)
  )
    return false;
  const reportResult = reportBindingResult(reportFailure);
  let isDevDemoScope = false;
  try {
    const connection = await loadDefaultExternalInterfaceRecord(instanceId, 'sva_mainserver');
    if (!connection?.enabled || typeof connection.publicConfig.graphqlBaseUrl !== 'string')
      return false;
    const scope = await readActiveScope(connection, context);
    if (!scope) return reportResult('scope_changed');
    isDevDemoScope =
      isStudioDevDemo(instanceId) && scope.primary_hostname === 'demo.studio-dev.smart-village.app';
    const url = await resolveIdentityUrl(connection.publicConfig.graphqlBaseUrl);
    if (!url) return reportResult('identity_url_invalid');
    const identity = await readServiceIdentity(
      connection,
      context,
      url,
      scope.primary_hostname,
      isDevDemoScope
    );
    if (!matchesIdentityDestination(identity, instanceId, scope.primary_hostname, isDevDemoScope))
      return reportResult('identity_destination_mismatch');
    if (!(await normalizePublicUpstreamUrl(identity.binding.issuer)))
      return reportResult('issuer_invalid');
    const existing = connection.publicConfig.translationService;
    if (existing !== undefined) {
      const parsed = translationServiceBindingSchema.safeParse(existing);
      if (!parsed.success || JSON.stringify(parsed.data) !== JSON.stringify(identity.binding))
        return reportResult('binding_mismatch');
    }
    return reportResult(
      'binding_save_conflict',
      await saveMainserverTranslationServiceBinding({
        connection,
        binding: identity.binding,
        generation: scope.generation,
        jobId: context.job.id,
        operation: lifecycle.operation,
        assignmentRevision: scope.assignment_revision,
        hostname: scope.primary_hostname,
      })
    );
  } catch (error) {
    return reportResult(
      readBindingFailureReason(error, isDevDemoScope && !context.abortSignal?.aborted)
    );
  }
};
