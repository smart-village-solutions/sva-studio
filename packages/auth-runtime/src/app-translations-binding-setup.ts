import type { ExternalInterfaceRecord } from '@sva/core';
import { z } from 'zod';
import { fetchBindingResponse, readBoundedJson } from './app-translations-binding-response.js';
import {
  AppTranslationSetupError,
  selectAppTranslationSetupCredentials,
} from './app-translations-setup-credentials.js';
import { withIamAppDb } from './db.js';
import type { StudioJobExecutionHandlerContext } from './plugin-operations/types.js';
import { normalizePublicUpstreamUrl } from './upstream-url-validation.js';

export const readActiveScope = (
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

export const requestServiceSetup = async (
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
