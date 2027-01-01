import { randomUUID } from 'node:crypto';
import { type ExternalInterfaceRecord } from '@sva/core';
import {
  loadDefaultExternalInterfaceRecord,
  loadExternalInterfaceRecordById,
} from '@sva/data-repositories/server';
import { createSdkLogger, fetchPublicHttps } from '@sva/server-runtime';
import { loadSvaMainserverSettings } from '@sva/sva-mainserver/server';
import type { InstanceInterfaceDraft } from './instance-interfaces';
import {
  parseSecretConfig,
  mapStoredTypeToKey,
} from './instance-interface-record-mapping.server.js';
import {
  buildSecretCiphertext,
  resolveVisibleStatus,
} from './instance-interface-record-helpers.server.js';
import { buildMailTransportRecord } from './instance-interface-mail-record.server.js';
import { buildMapGeocodingRecord } from './instance-interface-map-record.server.js';
import { buildDeepLRecord } from './instance-interface-deepl-record.server.js';
import { buildSsfTranslationRecord } from './instance-interface-ssf-record.server.js';
const logger = createSdkLogger({ component: 'instance-interfaces-server' });

const buildS3Record = (input: {
  readonly instanceId: string;
  readonly draft: Extract<InstanceInterfaceDraft, { type: 's3' }>;
  readonly interfaceId: string;
  readonly existing: ExternalInterfaceRecord | null;
  readonly hasDefaultRecord: boolean;
  readonly previousSecrets: Record<string, string>;
}): ExternalInterfaceRecord => {
  const nextSecretAccessKey =
    input.draft.config.secretAccessKey || input.previousSecrets.secretAccessKey || '';
  const existingPublicConfig = input.existing?.publicConfig ?? {};

  return {
    id: input.interfaceId,
    instanceId: input.instanceId,
    typeKey: 's3',
    ownerKind: 'host',
    ownerId: 'host',
    displayName: input.draft.name.trim(),
    alias: input.existing?.alias ?? input.interfaceId,
    enabled: input.draft.enabled,
    isDefault: input.existing?.isDefault ?? !input.hasDefaultRecord,
    category: 'object_storage',
    baseUrl: input.draft.config.endpoint.trim(),
    authMode: 'access_key',
    publicConfig: {
      ...existingPublicConfig,
      endpoint: input.draft.config.endpoint.trim(),
      region: input.draft.config.region.trim(),
      bucket: input.draft.config.bucket.trim(),
      accessKeyId: input.draft.config.accessKeyId.trim(),
      forcePathStyle: input.draft.config.forcePathStyle,
    },
    secretConfigCiphertext: buildSecretCiphertext({
      interfaceId: input.interfaceId,
      secretConfig: nextSecretAccessKey ? { secretAccessKey: nextSecretAccessKey } : {},
    }),
    statusCheckKind: 's3',
    visibleStatus: resolveVisibleStatus(input.draft.enabled, input.existing?.visibleStatus),
    lastCheckedAt: input.existing?.lastCheckedAt,
    lastCheckStatus: input.existing?.lastCheckStatus,
    lastCheckErrorCode: input.existing?.lastCheckErrorCode,
    lastCheckErrorMessage: input.existing?.lastCheckErrorMessage,
    createdAt: input.existing?.createdAt,
    updatedAt: input.existing?.updatedAt,
  };
};

const buildSupabaseRecord = (input: {
  readonly instanceId: string;
  readonly draft: Extract<InstanceInterfaceDraft, { type: 'supabase' }>;
  readonly interfaceId: string;
  readonly existing: ExternalInterfaceRecord | null;
  readonly hasDefaultRecord: boolean;
  readonly previousSecrets: Record<string, string>;
}): ExternalInterfaceRecord => {
  const nextSecretConfig = {
    databaseUrl: input.draft.config.databaseUrl || input.previousSecrets.databaseUrl || '',
    serviceRoleKey: input.draft.config.serviceRoleKey || input.previousSecrets.serviceRoleKey || '',
  };
  const existingPublicConfig = input.existing?.publicConfig ?? {};

  return {
    id: input.interfaceId,
    instanceId: input.instanceId,
    typeKey: 'supabase',
    ownerKind: 'host',
    ownerId: 'host',
    displayName: input.draft.name.trim(),
    alias: input.existing?.alias ?? input.interfaceId,
    enabled: input.draft.enabled,
    isDefault: input.existing?.isDefault ?? !input.hasDefaultRecord,
    category: 'database',
    baseUrl: input.draft.config.projectUrl.trim(),
    authMode: 'service_role',
    publicConfig: {
      ...existingPublicConfig,
      projectUrl: input.draft.config.projectUrl.trim(),
      schemaName: input.draft.config.schemaName.trim() || 'public',
    },
    secretConfigCiphertext: buildSecretCiphertext({
      interfaceId: input.interfaceId,
      secretConfig: Object.fromEntries(
        Object.entries(nextSecretConfig).flatMap(([key, value]) => (value ? [[key, value]] : []))
      ),
    }),
    statusCheckKind: 'supabase',
    visibleStatus: resolveVisibleStatus(input.draft.enabled, input.existing?.visibleStatus),
    lastCheckedAt: input.existing?.lastCheckedAt,
    lastCheckStatus: input.existing?.lastCheckStatus,
    lastCheckErrorCode: input.existing?.lastCheckErrorCode,
    lastCheckErrorMessage: input.existing?.lastCheckErrorMessage,
    createdAt: input.existing?.createdAt,
    updatedAt: input.existing?.updatedAt,
  };
};

const buildPostgresqlRecord = (input: {
  readonly instanceId: string;
  readonly draft: Extract<InstanceInterfaceDraft, { type: 'postgresql' }>;
  readonly interfaceId: string;
  readonly existing: ExternalInterfaceRecord | null;
  readonly hasDefaultRecord: boolean;
  readonly previousSecrets: Record<string, string>;
}): ExternalInterfaceRecord => {
  const databaseUrl = input.draft.config.databaseUrl || input.previousSecrets.databaseUrl || '';
  const existingPublicConfig = input.existing?.publicConfig ?? {};

  return {
    id: input.interfaceId,
    instanceId: input.instanceId,
    typeKey: 'postgresql',
    ownerKind: 'host',
    ownerId: 'host',
    displayName: input.draft.name.trim(),
    alias: input.existing?.alias ?? input.interfaceId,
    enabled: input.draft.enabled,
    isDefault: input.existing?.isDefault ?? !input.hasDefaultRecord,
    category: 'database',
    authMode: 'database_credentials',
    publicConfig: {
      ...existingPublicConfig,
      schemaName: input.draft.config.schemaName.trim() || 'public',
    },
    secretConfigCiphertext: buildSecretCiphertext({
      interfaceId: input.interfaceId,
      secretConfig: databaseUrl ? { databaseUrl } : {},
    }),
    statusCheckKind: 'postgresql',
    visibleStatus: resolveVisibleStatus(input.draft.enabled, input.existing?.visibleStatus),
    lastCheckedAt: input.existing?.lastCheckedAt,
    lastCheckStatus: input.existing?.lastCheckStatus,
    lastCheckErrorCode: input.existing?.lastCheckErrorCode,
    lastCheckErrorMessage: input.existing?.lastCheckErrorMessage,
    createdAt: input.existing?.createdAt,
    updatedAt: input.existing?.updatedAt,
  };
};

export const protectedDemo = 'https://wasserkarte.smartspeechflow.de';

export function teststadtWaterMap(instance: string) {
  return process.env.SVA_DEPLOYMENT_ENVIRONMENT === 'development' &&
    process.env.SVA_PUBLIC_BASE_URL === 'https://studio-dev.smart-village.app' &&
    instance === 'de-teststadt-dev' ? protectedDemo : undefined;
}

export function isAllowedThingsBoardOrigin(origin: string, instance: string) {
  if (origin === protectedDemo && process.env.NODE_ENV !== 'development') {
    return origin === teststadtWaterMap(instance);
  }
  if (process.env.NODE_ENV === 'development' && ['http://127.0.0.1:18080', 'http://127.0.0.1:18081'].includes(origin)) return true;
  return origin.startsWith('https://') && origin === process.env.SVA_THINGSBOARD_ORIGIN;
}
const hasSecretInput = (draft: Parameters<typeof buildRecordFromDraft>[0]['draft']): boolean =>
  draft.type === 's3'
    ? draft.config.secretAccessKey.length > 0
    : draft.type === 'ssf_translation'
      ? draft.config.apiKey.length > 0
      : draft.type === 'supabase'
        ? draft.config.databaseUrl.length > 0 || draft.config.serviceRoleKey.length > 0
        : draft.type === 'postgresql'
          ? draft.config.databaseUrl.length > 0
          : draft.type === 'mailTransport'
            ? draft.config.password.length > 0
            : draft.config.apiKey.length > 0;

const buildMeilisearchRecord = async (input: {
  instanceId: string;
  interfaceId: string;
  draft: Extract<InstanceInterfaceDraft, { type: 'meilisearch' }>;
  existing: ExternalInterfaceRecord | null;
  previousSecrets: Record<string, string>;
}): Promise<ExternalInterfaceRecord> => {
  const { instanceId, interfaceId, draft, existing, previousSecrets } = input;
  const { origin: rawOrigin, environment, municipalityIds, apiKey, referenceApiKey } = draft.config;
  const origin = new URL(rawOrigin).origin;
  const key = apiKey || (existing?.baseUrl === origin ? previousSecrets.apiKey : undefined);
  const sameReferenceIndex =
    existing?.baseUrl === origin && existing.publicConfig.environment === environment;
  const referenceKey =
    referenceApiKey || (sameReferenceIndex ? previousSecrets.referenceApiKey : undefined);
  const mainserver = await loadSvaMainserverSettings(instanceId);
  if ((draft.enabled && (!key || !mainserver?.enabled)) || (referenceKey && !key))
    throw new Error('meilisearch_incomplete');
  if (
    key &&
    origin === 'https://search.common.smart-village.app' &&
    !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(key)
  )
    throw new Error('meilisearch_requires_tenant_token');
  const secretConfigCiphertext = buildSecretCiphertext({
    interfaceId,
    secretConfig: {
      ...(key ? { apiKey: key } : {}),
      ...(referenceKey ? { referenceApiKey: referenceKey } : {}),
    },
  });
  if (key && !secretConfigCiphertext) throw new Error('meilisearch_incomplete');
  if (draft.enabled && key) {
    try {
      const { checkStudioSearchConnection } = await import('./plugin-server-runtime.server.js');
      await checkStudioSearchConnection(
        {
          url: origin,
          key,
          environment,
          municipalityIds: municipalityIds.split(',').map(Number),
        },
        fetchPublicHttps
      );
    } catch {
      throw new Error('meilisearch_connection_failed');
    }
  }
  return {
    id: interfaceId,
    instanceId,
    typeKey: 'meilisearch',
    ownerKind: 'host',
    ownerId: 'host',
    displayName: draft.name,
    alias: 'meilisearch',
    enabled: draft.enabled,
    isDefault: true,
    category: 'api',
    baseUrl: origin,
    authMode: 'api_key',
    publicConfig: {
      origin,
      environment,
      municipalityIds,
      graphqlBaseUrl: mainserver?.graphqlBaseUrl,
      ...(referenceKey ? { referenceApiKeyConfigured: true } : {}),
    },
    secretConfigCiphertext,
    statusCheckKind: 'meilisearch',
    visibleStatus: draft.enabled ? 'ok' : 'disabled',
    lastCheckedAt: draft.enabled ? new Date().toISOString() : undefined,
    lastCheckStatus: draft.enabled ? 'succeeded' : undefined,
    createdAt: existing?.createdAt,
  };
};

const readPreviousSecrets = (
  input: Parameters<typeof buildRecordFromDraft>[0],
  existing: ExternalInterfaceRecord | null,
  interfaceId: string
): Record<string, string> => {
  try {
    return existing ? parseSecretConfig(existing.secretConfigCiphertext, interfaceId) : {};
  } catch (error) {
    logger.error('Failed to read stored external interface secrets', {
      operation: 'build_interface_record',
      workspace_id: input.instanceId,
      interface_type: input.draft.type,
      existing_interface_id: input.existingId,
      interface_id: interfaceId,
      error_message: error instanceof Error ? error.message : String(error),
    });
    if (
      (input.draft.type === 'deepl' || input.draft.type === 'ssf_translation') &&
      input.draft.config.apiKey.trim()
    )
      return {};
    throw error;
  }
};

export const buildRecordFromDraft = async (input: {
  readonly instanceId: string;
  readonly draft: Extract<
    InstanceInterfaceDraft,
    {
      type:
        | 's3'
        | 'supabase'
        | 'postgresql'
        | 'mailTransport'
        | 'mapGeocoding'
        | 'deepl'
        | 'ssf_translation'
        | 'thingsboard'
        | 'meilisearch';
    }
  >;
  readonly existingId?: string;
}): Promise<ExternalInterfaceRecord> => {
  logger.info('Building external interface record from draft', {
    operation: 'build_interface_record',
    workspace_id: input.instanceId,
    interface_type: input.draft.type,
    existing_interface_id: input.existingId,
    has_secret_input: hasSecretInput(input.draft),
  });
  const existing = input.existingId
    ? await loadExternalInterfaceRecordById(input.instanceId, input.existingId)
    : null;
  if (input.existingId && !existing) {
    logger.warn('Requested external interface for update was not found', {
      operation: 'build_interface_record',
      workspace_id: input.instanceId,
      interface_type: input.draft.type,
      existing_interface_id: input.existingId,
    });
    throw new Error('interface_not_found');
  }
  if (existing?.ownerKind === 'plugin') {
    logger.warn('Rejected mutation of plugin-managed external interface', {
      operation: 'build_interface_record',
      workspace_id: input.instanceId,
      interface_id: existing.id,
      interface_owner_id: existing.ownerId,
    });
    throw new Error('plugin_managed_interface_read_only');
  }

  const interfaceId = existing?.id ?? randomUUID();
  const previousSecrets = readPreviousSecrets(input, existing, interfaceId);

  if (existing && existing.typeKey !== mapStoredTypeToKey(input.draft.type)) {
    logger.warn('Rejected external interface type change', {
      operation: 'build_interface_record',
      workspace_id: input.instanceId,
      existing_interface_id: input.existingId,
      previous_type: existing.typeKey,
      requested_type: input.draft.type,
    });
    throw new Error('interface_type_change_not_supported');
  }

  const defaultRecord =
    existing?.isDefault !== undefined
      ? existing
      : await loadDefaultExternalInterfaceRecord(
          input.instanceId,
          mapStoredTypeToKey(input.draft.type)
        );
  const sharedInput = {
    instanceId: input.instanceId,
    interfaceId,
    existing,
    hasDefaultRecord: Boolean(defaultRecord),
    previousSecrets,
  } as const;

  if (input.draft.type === 'thingsboard') {
    const { thingsBoardDraftSchema } = await import('./instance-interfaces.js');
    const { config, enabled, name } = thingsBoardDraftSchema.parse(input.draft);
    const origin = new URL(config.origin).origin;
    if (config.origin !== origin || !isAllowedThingsBoardOrigin(origin, input.instanceId))
      throw new Error('thingsboard_invalid_origin');
    if (defaultRecord && !existing) throw new Error('interface_conflict');
    const apiKey =
      config.apiKey || (existing?.baseUrl === origin ? previousSecrets.apiKey : undefined);
    if (!apiKey) throw new Error('thingsboard_key_required');
    const secretConfigCiphertext = buildSecretCiphertext({ interfaceId, secretConfig: { apiKey } });
    if (!secretConfigCiphertext) throw new Error('thingsboard_key_required');
    return {
      id: interfaceId,
      instanceId: input.instanceId,
      typeKey: 'thingsboard',
      ownerKind: 'host',
      ownerId: 'host',
      alias: 'thingsboard',
      displayName: name,
      category: 'api',
      enabled,
      isDefault: true,
      baseUrl: origin,
      publicConfig: { origin },
      secretConfigCiphertext,
      statusCheckKind: 'thingsboard',
      visibleStatus: enabled ? 'unknown' : 'disabled',
    };
  }
  if (input.draft.type === 'deepl') return buildDeepLRecord({ ...sharedInput, draft: input.draft });
  if (input.draft.type === 'ssf_translation')
    return buildSsfTranslationRecord({ ...sharedInput, draft: input.draft });
  if (input.draft.type === 'meilisearch') {
    if (defaultRecord && !existing) throw new Error('meilisearch_already_configured');
    return buildMeilisearchRecord({ ...sharedInput, draft: input.draft });
  }

  return input.draft.type === 's3'
    ? buildS3Record({ ...sharedInput, draft: input.draft })
    : input.draft.type === 'supabase'
      ? buildSupabaseRecord({ ...sharedInput, draft: input.draft })
      : input.draft.type === 'postgresql'
        ? buildPostgresqlRecord({ ...sharedInput, draft: input.draft })
        : input.draft.type === 'mailTransport'
          ? buildMailTransportRecord({ ...sharedInput, draft: input.draft })
          : buildMapGeocodingRecord({ ...sharedInput, draft: input.draft });
};
