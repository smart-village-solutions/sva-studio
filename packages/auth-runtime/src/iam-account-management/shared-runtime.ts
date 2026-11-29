import { metrics } from '@opentelemetry/api';
import { createSdkLogger } from '@sva/server-runtime';
import type { IdentityProviderPort } from '../identity-provider-port.js';
import {
  KeycloakAdminClient,
  getKeycloakAdminClientConfigFromEnv,
  getKeycloakTenantAdminClientConfigFromEnv,
} from '../keycloak-admin-client.js';
import { loadInstanceById } from '@sva/data-repositories/server';
import { getIamDatabaseUrl } from '../runtime-secrets.js';
import { createPoolResolver, type QueryClient, withResolvedInstanceDb } from '../db.js';
import { resolveTenantAdminClientSecret } from '../config-tenant-secret.js';

export const resolvePool = createPoolResolver(getIamDatabaseUrl);
const logger = createSdkLogger({ component: 'iam-account-management', level: 'info' });

let identityProviderCache: IdentityProviderResolution | null | undefined;

export type IdentityProviderResolution = {
  provider: IdentityProviderPort;
  realm: string;
  source: 'global' | 'instance';
  clientId: string;
  adminRealm: string;
  executionMode: 'platform_admin' | 'tenant_admin' | 'break_glass';
  getCircuitBreakerState?: () => number;
};

type ResolvedInstanceMetadata = NonNullable<Awaited<ReturnType<typeof loadInstanceById>>>;

export const resolveIdentityProvider = () => {
  if (identityProviderCache !== undefined) {
    return identityProviderCache;
  }

  try {
    const config = getKeycloakAdminClientConfigFromEnv();
    const client = new KeycloakAdminClient(config);
    identityProviderCache = {
      provider: client,
      realm: config.realm,
      source: 'global',
      clientId: config.clientId,
      adminRealm: config.adminRealm ?? config.realm,
      executionMode: 'platform_admin',
      getCircuitBreakerState: () => client.getCircuitBreakerState(),
    };
  } catch (error) {
    logger.warn('Global identity provider resolution failed', {
      reason_code: 'identity_provider_resolution_failed',
      error_type: error instanceof Error ? error.constructor.name : typeof error,
    });
    identityProviderCache = null;
  }

  return identityProviderCache;
};

const createIdentityProviderResolution = (
  config: ConstructorParameters<typeof KeycloakAdminClient>[0],
  source: IdentityProviderResolution['source'],
  executionMode: IdentityProviderResolution['executionMode']
): IdentityProviderResolution => {
  const client = new KeycloakAdminClient(config);
  return {
    provider: client,
    realm: config.realm,
    source,
    clientId: config.clientId,
    adminRealm: config.adminRealm ?? config.realm,
    executionMode,
    getCircuitBreakerState: () => client.getCircuitBreakerState(),
  };
};

const logResolvedInstanceIdentityProvider = (
  instanceId: string,
  resolution: IdentityProviderResolution
): void => {
  logger.info('Instance identity provider resolved', {
    instance_id: instanceId,
    realm: resolution.realm,
    admin_realm: resolution.adminRealm,
    client_id: resolution.clientId,
    source: resolution.source,
    execution_mode: resolution.executionMode,
  });
};

const loadInstanceForIdentityProvider = async (
  instanceId: string,
  executionMode: IdentityProviderResolution['executionMode']
): Promise<ResolvedInstanceMetadata | null> => {
  const instance = await loadInstanceById(instanceId).catch((error: unknown) => {
    logger.warn('Instance identity provider resolution failed while loading instance metadata', {
      instance_id: instanceId,
      reason_code: 'instance_lookup_failed',
      error_type: error instanceof Error ? error.constructor.name : typeof error,
      execution_mode: executionMode,
    });
    return null;
  });
  if (!instance) {
    logger.warn('Instance identity provider resolution returned no instance metadata', {
      instance_id: instanceId,
      reason_code: 'instance_not_found',
      execution_mode: executionMode,
    });
  }
  return instance;
};

const resolveBreakGlassIdentityProvider = (
  instanceId: string,
  instance: ResolvedInstanceMetadata,
  executionMode: IdentityProviderResolution['executionMode']
): IdentityProviderResolution | null => {
  try {
    const resolution = createIdentityProviderResolution(
      getKeycloakAdminClientConfigFromEnv(instance.authRealm),
      'instance',
      executionMode
    );
    logResolvedInstanceIdentityProvider(instanceId, resolution);
    return resolution;
  } catch (error) {
    logger.warn('Instance identity provider resolution failed in break-glass mode', {
      instance_id: instanceId,
      reason_code: 'break_glass_resolution_failed',
      error_type: error instanceof Error ? error.constructor.name : typeof error,
      execution_mode: executionMode,
    });
    return null;
  }
};

const resolveTenantAdminIdentityProvider = async (
  instanceId: string,
  instance: ResolvedInstanceMetadata,
  executionMode: IdentityProviderResolution['executionMode'],
  tenantAdminClientSecret?: string
): Promise<IdentityProviderResolution | null> => {
  try {
    const resolvedSecret = tenantAdminClientSecret?.trim()
      ? tenantAdminClientSecret.trim()
      : (await resolveTenantAdminClientSecret(instanceId)).secret;
    const resolvedClientId = instance.tenantAdminClient?.clientId;
    if (!resolvedSecret || !resolvedClientId) {
      logger.warn(
        'Instance identity provider resolution returned incomplete tenant admin credentials',
        {
          instance_id: instanceId,
          reason_code: 'tenant_admin_credentials_incomplete',
          execution_mode: executionMode,
          has_client_id: Boolean(resolvedClientId),
          has_client_secret: Boolean(resolvedSecret),
        }
      );
      return null;
    }

    const resolution = createIdentityProviderResolution(
      getKeycloakTenantAdminClientConfigFromEnv({
        realm: instance.authRealm,
        clientId: resolvedClientId,
        clientSecret: resolvedSecret,
      }),
      'instance',
      executionMode
    );
    logResolvedInstanceIdentityProvider(instanceId, resolution);
    return resolution;
  } catch (error) {
    logger.warn(
      'Instance identity provider resolution failed while loading tenant admin credentials',
      {
        instance_id: instanceId,
        reason_code: 'tenant_admin_resolution_failed',
        error_type: error instanceof Error ? error.constructor.name : typeof error,
        execution_mode: executionMode,
      }
    );
    return null;
  }
};

export const resolveIdentityProviderForInstance = async (
  instanceId: string,
  options: {
    executionMode?: 'tenant_admin' | 'break_glass';
    tenantAdminClientSecret?: string;
  } = {}
): Promise<IdentityProviderResolution | null> => {
  const executionMode = options.executionMode ?? 'tenant_admin';
  const instance = await loadInstanceForIdentityProvider(instanceId, executionMode);
  if (!instance) {
    return null;
  }

  if (executionMode === 'break_glass') {
    return resolveBreakGlassIdentityProvider(instanceId, instance, executionMode);
  }

  return resolveTenantAdminIdentityProvider(
    instanceId,
    instance,
    executionMode,
    options.tenantAdminClientSecret
  );
};

export const isKeycloakIdentityProvider = (
  provider: IdentityProviderPort
): provider is KeycloakAdminClient => provider instanceof KeycloakAdminClient;

const meter = metrics.getMeter('sva.iam.service');

const iamCircuitBreakerGauge = meter.createObservableGauge('iam_circuit_breaker_state', {
  description: 'Circuit breaker state for Keycloak admin integration (0=closed, 2=open).',
});

iamCircuitBreakerGauge.addCallback((result) => {
  const idp = resolveIdentityProvider();
  result.observe(idp?.getCircuitBreakerState ? idp.getCircuitBreakerState() : 0);
});

export const withInstanceScopedDb = async <T>(
  instanceId: string,
  work: (client: QueryClient) => Promise<T>
): Promise<T> => withResolvedInstanceDb(resolvePool, instanceId, work);

const IDEMPOTENCY_CLEANUP_INTERVAL_MS = 60_000;
let nextCleanupAt = 0;

export const cleanupExpiredIdempotencyKeys = async (client: QueryClient) => {
  const now = Date.now();
  if (now < nextCleanupAt) {
    return;
  }
  nextCleanupAt = now + IDEMPOTENCY_CLEANUP_INTERVAL_MS;
  // Preserve the original readback evidence while a Mainserver gallery write is unresolved.
  await client.query(`
DELETE FROM iam.idempotency_keys AS key
WHERE key.expires_at < NOW()
  AND NOT EXISTS (
    SELECT 1 FROM iam.mainserver_mutation_journal AS pending
    WHERE pending.instance_id = key.instance_id
      AND pending.actor_account_id = key.actor_account_id
      AND pending.operation_external_id = key.idempotency_key
      AND pending.gallery_write_scope IS NOT NULL
      AND pending.gallery_write_outcome IS NULL
      AND CASE pending.content_type
        WHEN 'jobs.job' THEN key.endpoint IN (
          'mainserver:jobs:expected', 'mainserver:jobs:write',
          'mainserver:jobs:delete:expected', 'mainserver:jobs:delete:write'
        )
        WHEN 'construction-sites.construction-site' THEN key.endpoint IN (
          'mainserver:construction-sites:expected', 'mainserver:construction-sites:write'
        )
        WHEN 'vouchers.voucher' THEN key.endpoint IN (
          '/api/v1/mainserver/vouchers:prepare', '/api/v1/mainserver/vouchers:commit'
        )
        ELSE FALSE
      END
  );
`);
};
