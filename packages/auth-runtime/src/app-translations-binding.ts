import {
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
import { withIamAppDb } from './db.js';
import { normalizePublicUpstreamUrl } from './upstream-url-validation.js';
import {
  AppTranslationSetupError,
  selectAppTranslationSetupCredentials,
} from './app-translations-setup-credentials.js';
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

const readActiveScope = (
  connection: ExternalInterfaceRecord,
  context: StudioJobExecutionHandlerContext
) =>
  withIamAppDb(async (client) => {
    await client.query("SELECT set_config('app.instance_id', $1, true)", [connection.instanceId]);
    const result = await client.query<{
      primary_hostname: string;
      generation: string;
      assignment_revision: string;
    }>(
      `SELECT i.primary_hostname, l.desired_generation::text AS generation, e.xmin::text AS assignment_revision
     FROM iam.instances i
     JOIN iam.instance_modules m ON m.instance_id=i.id AND m.module_id='app-translations'
     JOIN iam.instance_plugin_lifecycle l ON l.instance_id=m.instance_id AND l.plugin_id=m.module_id
     JOIN iam.instance_external_interfaces e ON e.instance_id=i.id AND e.id=$2
     WHERE i.id=$1 AND i.status='active'
       AND (($6='suspend' AND l.access_state='suspended')
         OR ($6<>'suspend' AND m.effective_active AND (l.access_state='active' OR ($6='reactivate' AND l.access_state='suspended'))))
       AND l.desired_generation=$4::bigint AND l.active_job_id=$5::uuid AND l.claimed_generation=l.desired_generation AND l.desired_operation=$6
       AND e.enabled AND e.is_default AND e.public_config_json=$3::jsonb`,
      [
        connection.instanceId,
        connection.id,
        JSON.stringify(connection.publicConfig),
        context.tenantLifecycle?.generation,
        context.job.id,
        context.tenantLifecycle?.operation,
      ]
    );
    return result.rows.length === 1 ? result.rows[0] : undefined;
  });

export const readAppTranslationServiceBinding = async (instanceId: string): Promise<boolean> => {
  const connection = await loadDefaultExternalInterfaceRecord(instanceId, 'sva_mainserver');
  return (
    !!connection?.enabled &&
    translationServiceBindingSchema.safeParse(connection.publicConfig.translationService).success
  );
};

const setupPermissionChanged = (organizationId: string | undefined): Error =>
  organizationId
    ? new Error('mainserver_setup_scope_changed')
    : new AppTranslationSetupError('mainserver_setup_actor_forbidden');

const readOAuthTokenUrl = async (value: unknown): Promise<string> => {
  if (typeof value !== 'string')
    throw new AppTranslationSetupError('mainserver_setup_credentials_missing');
  const url = await normalizePublicUpstreamUrl(value);
  if (!url) throw new AppTranslationSetupError('mainserver_setup_credentials_unavailable');
  return url;
};

const requestServiceSetup = async (
  connection: ExternalInterfaceRecord,
  context: StudioJobExecutionHandlerContext,
  url: string,
  studioUrl: string,
  expectedHostname: string,
  newsPolicy?: {
    readonly newsEnabled: boolean;
    readonly locales: readonly string[];
    readonly languageNames: Readonly<Record<string, string>>;
    readonly generation: number;
    readonly serviceSubject: string;
  }
): Promise<Response> => {
  const tokenUrl = await readOAuthTokenUrl(connection.publicConfig.oauthTokenUrl);
  const signal = context.abortSignal
    ? AbortSignal.any([context.abortSignal, AbortSignal.timeout(35000)])
    : AbortSignal.timeout(35000);
  const attempted: string[] = [];
  while (true) {
    signal.throwIfAborted();
    const { credentials, organizationId, stillAllowed } =
      await selectAppTranslationSetupCredentials(connection.instanceId, context, attempted);
    const tokenResponse = await fetchBindingResponse(tokenUrl, {
      method: 'POST',
      redirect: 'error',
      signal,
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: credentials.apiKey,
        client_secret: credentials.apiSecret,
      }),
    });
    const token = z
      .object({
        access_token: z
          .string()
          .min(1)
          .max(4096)
          .regex(/^[A-Za-z0-9._~+/-]+=*$/),
      })
      .parse(await readBoundedJson(tokenResponse));
    // A queued activation may have been superseded while requesting the token.
    const currentScope = await readActiveScope(connection, context);
    if (!currentScope || currentScope.primary_hostname !== expectedHostname)
      throw new Error('mainserver_setup_scope_changed');
    if (!(await stillAllowed())) {
      throw setupPermissionChanged(organizationId);
    }
    const response = await fetchBindingResponse(url, {
      method: 'POST',
      redirect: 'error',
      signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token.access_token}`,
      },
      body: JSON.stringify({ instanceId: connection.instanceId, studioUrl, ...newsPolicy }),
    });
    // Only a definitive permission denial permits trying another existing identity.
    if (response.status !== 403 || !organizationId) return response;
    await response.body?.cancel().catch(() => undefined);
    attempted.push(organizationId);
  }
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
  return [...new Set([...selection.setup.selectedLocales, ...pilotLocales])].sort();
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
const reportBindingResult =
  (reportFailure?: (reasonCode: string) => void) =>
  (reasonCode: string, accepted = false): boolean => {
    if (!accepted) reportFailure?.(reasonCode);
    return accepted;
  };
const readBindingFailureReason = (error: unknown): string =>
  error instanceof AppTranslationSetupError ? error.message : 'identity_reconcile_failed';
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
          : `https://${scope.primary_hostname}${translationPath}`,
        scope.primary_hostname
      );
      // A regular setup cannot replace the existing Staging destination.
      // Retry discovery so the managed handover can confirm the old identity first.
      if (demoDiscoveryUnavailable && response.status === 409) {
        await response.body?.cancel().catch(() => undefined);
        throw new MainserverIdentityUnavailableError();
      }
    }
    const identity = identitySchema.parse(await readBoundedJson(response));
    const destinations = [`https://${scope.primary_hostname}${translationPath}`];
    const publicBase = httpsUrl.safeParse(process.env.SVA_PUBLIC_BASE_URL);
    if (publicBase.success) destinations.push(new URL(translationPath, publicBase.data).toString());
    const transfersDemoFromStaging =
      isDevDemoScope &&
      identity.studioUrl === `https://studio-staging.smart-village.app${translationPath}`;
    if (
      identity.instanceId !== instanceId ||
      (!destinations.includes(identity.studioUrl) && !transfersDemoFromStaging)
    )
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
    if (
      isDevDemoScope &&
      !context.abortSignal?.aborted &&
      error instanceof MainserverIdentityUnavailableError
    )
      return reportResult('mainserver_identity_unavailable');
    return reportResult(readBindingFailureReason(error));
  }
};
