import { createHash } from 'node:crypto';
import type { CatalogValue } from '@sva/core';
import { loadDefaultExternalInterfaceRecord } from '@sva/data-repositories/server';
import { createSdkLogger } from '@sva/server-runtime';
import { withIamAppDb } from './db.js';
import { translationServiceBindingSchema as bindingSchema } from './app-translations-binding.js';
import { readBoundedCatalogBody } from './app-translations.js';
import {
  loadTranslationProviderRecords,
  resolveTranslationProviders,
  translateWithInstanceProvider,
  type TranslationProviderPin,
} from './app-translations-providers.js';
import { loadTranslationDispatch } from './app-translations-dispatch.js';
import {
  readSsfTranslationConfig,
  selectSsfTranslationTarget,
  translateSsfValues,
} from './app-translations-ssf.js';
import { translationFailureIsTerminal } from './app-translations-provider-values.js';
import { translateStaticHtml } from './app-translations-static-html.js';
import { consumeRateLimit } from './shared/rate-limit.js';
import {
  readBearerToken,
  verifyServiceJwt,
  isServiceIdentityProviderUnavailable,
} from './service-token.js';
import {
  assertTranslatedEntries,
  translationServiceRequestSchema,
  type TranslationServiceInput,
} from './app-translations-service-contract.js';

const logger = createSdkLogger({ component: 'app-translation-service', level: 'info' });
const safeProviderErrorCodes = new Set([
  'deepl_rate_limited',
  'deepl_unavailable',
  'ssf_translation_unavailable',
]);

const reply = (status: number, data: unknown) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });

const replyUnavailable = (
  correlation: Record<string, unknown>,
  reason: string,
  providerErrorCode?: string
) => {
  const event = 'app_translation.service_unavailable';
  logger.warn(event, {
    event,
    http_status: 503,
    route_template: '/api/v1/app-translations/translate',
    reason_code: reason,
    ...(providerErrorCode ? { provider_error_code: providerErrorCode } : {}),
  });
  return reply(503, { ...correlation, error: 'service_unavailable', retryable: true });
};

const replyToTranslationFailure = (
  correlation: Record<string, unknown>,
  reason: string,
  error: unknown
) => {
  if (translationFailureIsTerminal(error))
    return reply(502, { ...correlation, error: 'translation_failed', retryable: false });
  const providerErrorCode =
    reason === 'translation_provider_failed' &&
    error instanceof Error &&
    safeProviderErrorCodes.has(error.message)
      ? error.message
      : undefined;
  return replyUnavailable(correlation, reason, providerErrorCode);
};

const readAccess = async (
  instanceId: string,
  targetLocale: TranslationServiceInput['targetLocale'],
  pin?: TranslationProviderPin
) => {
  const connection = await loadDefaultExternalInterfaceRecord(instanceId, 'sva_mainserver');
  const binding = bindingSchema.safeParse(connection?.publicConfig.translationService);
  if (!connection?.enabled || !binding.success) return null;
  // This adapter uses only instance-owned configuration, never an inferred organization.
  const scope = await withIamAppDb(async (client) => {
    await client.query("SELECT set_config('app.instance_id', $1, true)", [instanceId]);
    const result = await client.query<{ generation: string }>(
      `SELECT l.desired_generation::text AS generation
       FROM iam.instances i
       JOIN iam.instance_modules m ON m.instance_id=i.id AND m.module_id='app-translations'
       JOIN iam.instance_plugin_lifecycle l ON l.instance_id=m.instance_id AND l.plugin_id=m.module_id
       WHERE i.id=$1 AND i.status='active' AND m.effective_active AND l.access_state='active'`,
      [instanceId]
    );
    return result.rows.length === 1 ? result.rows[0] : null;
  });
  if (!scope) return null;
  const common = { binding: binding.data, connection, scope };
  const { deepL, ssf } = await loadTranslationProviderRecords(instanceId);
  const pilot = ssf ? null : readSsfTranslationConfig(instanceId);
  const pilotTarget = pilot && selectSsfTranslationTarget(pilot, targetLocale);
  if (pilot && pilotTarget && (!pin || pin.interfaceId === 'pilot')) {
    const pilotPin = {
      interfaceId: 'pilot',
      credentialRevision: createHash('sha256')
        .update(JSON.stringify([pilot.origin, pilot.key, pilot.locales]))
        .digest('hex'),
    };
    if (pin && pin.credentialRevision !== pilotPin.credentialRevision) return null;
    return {
      ...common,
      providerVersion: [pilotPin.credentialRevision],
      pin: pilotPin,
      targetCode: pilotTarget,
      translate: (values: readonly CatalogValue[], signal: AbortSignal) =>
        translateSsfValues(pilot, pilotTarget, values, signal),
    };
  }
  const chosen = resolveTranslationProviders(deepL, ssf).select(targetLocale, pin);
  if (!chosen) return null;
  return {
    ...common,
    providerVersion: [chosen.record.id, chosen.record.updatedAt, chosen.pin.credentialRevision],
    pin: chosen.pin,
    targetCode: chosen.targetCode,
    translate: (values: readonly CatalogValue[], signal: AbortSignal) =>
      translateWithInstanceProvider(chosen.record, chosen.targetCode, values, signal),
  };
};

type TranslationServiceAccess = NonNullable<Awaited<ReturnType<typeof readAccess>>>;

const translateForService = async (
  input: TranslationServiceInput,
  access: TranslationServiceAccess,
  requestSignal: AbortSignal,
  correlation: Record<string, unknown>
) => {
  const deadline = AbortSignal.timeout(35000);
  const signal = AbortSignal.any([requestSignal, deadline]);
  const replyAborted = () =>
    replyUnavailable(
      correlation,
      signal.reason === deadline.reason ? 'translation_timeout' : 'translation_request_aborted'
    );
  try {
    const translated =
      input.profileId === 'static-html-v1'
        ? await translateStaticHtml(access.translate, input.entries[0].text, signal)
        : await access.translate(
            input.entries.map((entry) => entry.text),
            signal
          );
    return signal.aborted ? replyAborted() : translated;
  } catch (error) {
    if (signal.aborted && !translationFailureIsTerminal(error)) return replyAborted();
    throw error;
  }
};

const accessUnchanged = (
  current: TranslationServiceAccess | null,
  access: TranslationServiceAccess
): boolean =>
  current !== null &&
  JSON.stringify(current.binding) === JSON.stringify(access.binding) &&
  current.scope.generation === access.scope.generation &&
  current.connection.id === access.connection.id &&
  JSON.stringify(current.connection.updatedAt) === JSON.stringify(access.connection.updatedAt) &&
  JSON.stringify(current.providerVersion) === JSON.stringify(access.providerVersion) &&
  current.targetCode === access.targetCode;
const authenticateTranslation = async (
  input: TranslationServiceInput,
  token: string,
  correlation: Record<string, unknown>
) => {
  const connection = await loadDefaultExternalInterfaceRecord(input.instanceId, 'sva_mainserver');
  const binding = bindingSchema.safeParse(connection?.publicConfig.translationService);
  if (!connection?.enabled || !binding.success)
    return reply(403, { ...correlation, error: 'translation_forbidden', retryable: false });
  let identity;
  try {
    identity = await verifyServiceJwt(token, binding.data);
  } catch (error) {
    if (isServiceIdentityProviderUnavailable(error))
      return replyUnavailable(correlation, 'service_identity_provider_unavailable');
    return reply(401, {
      ...correlation,
      error: 'service_authentication_invalid',
      retryable: false,
    });
  }
  if (identity.azp !== binding.data.clientId || identity.sub !== binding.data.subject)
    return reply(403, { ...correlation, error: 'translation_forbidden', retryable: false });
  return { binding: binding.data, identity };
};

const readTranslationRequest = async (request: Request) => {
  if (request.method !== 'POST')
    return reply(405, { error: 'method_not_allowed', retryable: false });
  const token = readBearerToken(request);
  if (!token) return reply(401, { error: 'service_authentication_invalid', retryable: false });
  if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json')
    return reply(415, { error: 'invalid_translation_request', retryable: false });
  const body = await readBoundedCatalogBody(request, 100000);
  if (!body.ok)
    return reply(body.response.status, { error: 'invalid_translation_request', retryable: false });
  const parsed = translationServiceRequestSchema.safeParse(body.data);
  if (!parsed.success)
    return reply(400, { error: 'invalid_translation_request', retryable: false });
  return { input: parsed.data, token };
};

export const appTranslationServiceHandler = async (request: Request): Promise<Response> => {
  const parsed = await readTranslationRequest(request);
  if (parsed instanceof Response) return parsed;
  const { input, token } = parsed;
  const correlation = {
    schemaVersion: 1,
    requestId: input.requestId,
    sourceDigest: input.sourceDigest,
    profileId: input.profileId,
    sourceLocale: input.sourceLocale,
    targetLocale: input.targetLocale,
  };
  let failureReason = 'translation_service_binding_check_failed';
  try {
    const authenticated = await authenticateTranslation(input, token, correlation);
    if (authenticated instanceof Response) return authenticated;
    const { binding, identity } = authenticated;
    failureReason = 'translation_dispatch_lookup_failed';
    const dispatch = await loadTranslationDispatch(input, binding.subject);
    if (dispatch.pin && dispatch.pin.request !== dispatch.request)
      return reply(403, { ...correlation, error: 'translation_forbidden', retryable: false });
    failureReason = 'translation_access_check_failed';
    const access = await readAccess(input.instanceId, input.targetLocale, dispatch.pin);
    if (!access || JSON.stringify(access.binding) !== JSON.stringify(binding))
      return reply(403, { ...correlation, error: 'translation_forbidden', retryable: false });
    failureReason = 'translation_rate_limit_check_failed';
    const limited = consumeRateLimit({
      instanceId: input.instanceId,
      actorKeycloakSubject: `translation-service:${access.binding.subject}`,
      scope: 'bulk',
    });
    if (limited) return reply(429, { ...correlation, error: 'rate_limited', retryable: true });
    failureReason = 'translation_dispatch_claim_failed';
    if (!(await dispatch.claim(access.pin)))
      return replyUnavailable(correlation, 'translation_dispatch_claim_conflict');
    failureReason = 'translation_provider_failed';
    const translated = await translateForService(input, access, request.signal, correlation);
    if (translated instanceof Response) return translated;
    if (typeof identity.exp === 'number' && identity.exp * 1000 <= Date.now())
      return reply(401, {
        ...correlation,
        error: 'service_authentication_invalid',
        retryable: false,
      });
    failureReason = 'translation_result_processing_failed';
    assertTranslatedEntries(input, translated);
    failureReason = 'translation_access_recheck_failed';
    const current = await readAccess(input.instanceId, input.targetLocale, access.pin);
    if (!accessUnchanged(current, access))
      return reply(403, { ...correlation, error: 'translation_forbidden', retryable: false });
    failureReason = 'translation_result_processing_failed';
    const result = {
      ...correlation,
      entries: input.entries.map((entry, index) => ({ ...entry, text: translated[index] })),
    };
    if (new TextEncoder().encode(JSON.stringify(result)).length > 150000)
      throw new Error('deepl_invalid_response');
    return reply(200, result);
  } catch (error) {
    return replyToTranslationFailure(correlation, failureReason, error);
  }
};
