import { handleSearchReferences, readSearchReferences } from './search-references.server.js';
import {
  hasLegacyMeilisearchSource,
  meilisearchPublicConfigSchema,
} from './instance-interface-meilisearch.js';
import {
  readConfiguredPluginTenantAccess,
  readEffectiveSvaMainserverCredentialsWithStatus,
  readMainserverScopeResolverMode,
  resolveMainserverEditorialPrincipals,
  resolveEffectivePermissions,
  withAuthenticatedUser,
} from '@sva/auth-runtime/server';
import { convertRichTextHtmlToPlainText } from '@sva/core';
import {
  loadDefaultExternalInterfaceRecord,
  loadInstanceById,
} from '@sva/data-repositories/server';
import { fetchPublicHttps } from '@sva/server-runtime';
import type { SearchHost, SearchUserContext } from '@sva/plugin-search/server';
import type {
  SearchCandidate,
  SearchDocument,
  SearchQuery,
  SearchResolution,
} from '@sva/plugin-search/search-contract';
import { studioServerPluginSnapshot } from './plugin-catalog.server.js';
import { studioMainserverGenericTypeRegistry } from './mainserver-generic-type-registry.server.js';
import { parseSecretConfig } from './instance-interface-record-mapping.server.js';
import {
  getMainserverContentBinding,
  mainserverContentBindings,
  type MainserverUpstreamModel,
} from './mainserver-content-bindings.js';

const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const string = (value: unknown): string => (typeof value === 'string' ? value : '');
// GenericItem candidates resolve through their genericType instead.
const searchContentTypeByModel = new Map<string, string>(
  mainserverContentBindings.flatMap((binding) =>
    'upstreamModel' in binding && binding.upstreamModel !== 'GenericItem'
      ? [[binding.upstreamModel, binding.contentType]]
      : []
  )
);
const dispatchSearchRead = async (
  model: MainserverUpstreamModel,
  request: Request
): Promise<Response | null> => {
  if (model === 'GenericItem') {
    const { dispatchSvaMainserverGenericItemFamilyRequest } =
      await import('./mainserver-generic-item-dispatch.server.js');
    return dispatchSvaMainserverGenericItemFamilyRequest(request);
  }
  const mainserver = await import('@sva/sva-mainserver/server');
  const handlers = {
    NewsItem: mainserver.dispatchSvaMainserverNewsRequest,
    EventRecord: mainserver.dispatchSvaMainserverEventsRequest,
    PointOfInterest: mainserver.dispatchSvaMainserverPoiRequest,
  } satisfies Record<Exclude<MainserverUpstreamModel, 'GenericItem'>, unknown>;
  return handlers[model](request);
};
// Retain the proven source order for this request without storing any credentials.
const principalsByRequest = new WeakMap<
  Request,
  {
    sources: readonly ('organization' | 'user')[];
    readableTypes: ReadonlySet<string>;
    complete: boolean;
  }
>();
const typeFor = async (
  context: SearchUserContext,
  candidate: SearchCandidate,
  principal: 'organization' | 'user'
): Promise<{ contentType: string; visible: boolean; source?: Record<string, unknown> }> => {
  const modelContentType = searchContentTypeByModel.get(candidate.model);
  if (modelContentType) return { contentType: modelContentType, visible: true };
  const instanceId = context.actor.instanceId;
  if (!instanceId) throw new Error('missing_instance');
  const { getSvaMainserverGenericItem } = await import('@sva/sva-mainserver/server');
  const item = await getSvaMainserverGenericItem({
    instanceId,
    keycloakSubject: context.actor.id,
    activeOrganizationId: context.activeOrganizationId,
    actingPrincipalType: principal,
    ...(readMainserverScopeResolverMode() === 'automatic' ? { editorialRead: true } : {}),
    genericItemId: candidate.id,
  });
  return {
    contentType:
      studioMainserverGenericTypeRegistry.get(item.genericType) ?? 'generic-items.generic-item',
    visible: item.visible === true,
    source: { ...item },
  };
};
const plainText = (value: unknown): string =>
  convertRichTextHtmlToPlainText(string(value), { includeLinkUrls: false })
    .replace(/\s+/gu, ' ')
    .trim();
const mapDocument = (
  data: Record<string, unknown>,
  contentType: string,
  href: string
): SearchDocument => {
  const provider = record(data.dataProvider);
  const blocks = Array.isArray(data.contentBlocks)
    ? data.contentBlocks.flatMap((block) => {
        const item = record(block);
        return item ? [item] : [];
      })
    : [];
  const categories = Array.isArray(data.categories)
    ? data.categories.flatMap((category) => {
        const item = record(category);
        return typeof category === 'string'
          ? [category]
          : item && typeof item.name === 'string'
            ? [item.name]
            : [];
      })
    : [];
  const title = plainText(data.title || data.name || blocks[0]?.title);
  const excerpt = plainText(
    data.description ||
      data.shortDescription ||
      blocks.map((block) => string(block.intro) + ' ' + string(block.body)).join(' ')
  ).slice(0, 280);
  return {
    id: string(data.id),
    contentType,
    title,
    excerpt,
    href,
    providerId: string(provider?.id),
    providerName: string(provider?.name),
    categories,
  };
};

const resolveDeniedCandidate = (
  query: SearchQuery,
  candidate: SearchCandidate
): SearchResolution => {
  if (
    (query.provider && candidate.providerId === undefined) ||
    (query.categories.length && candidate.categories === undefined)
  )
    return { kind: 'unresolved' };
  if (query.provider && query.provider !== candidate.providerId) return { kind: 'excluded' };
  if (
    query.categories.length &&
    !query.categories.some((category) =>
      candidate.categories?.some((value) => plainText(value) === category)
    )
  )
    return { kind: 'excluded' };
  return { kind: 'denied' };
};

const resolveSearchCandidateThroughSource = async (
  context: SearchUserContext,
  query: SearchQuery,
  candidate: SearchCandidate,
  principal: 'organization' | 'user',
  readableTypes: ReadonlySet<string>
): Promise<SearchResolution> => {
  try {
    const { contentType, visible, source } = await typeFor(context, candidate, principal);
    if (!readableTypes.has(contentType) || (query.types.length && !query.types.includes(contentType))) {
      return { kind: 'excluded' };
    }
    if (!visible) return { kind: 'unresolved' };
    const binding = getMainserverContentBinding(contentType);
    if (!binding?.upstreamModel || !binding.collectionSegment) return { kind: 'unresolved' };
    const definition = studioServerPluginSnapshot.registry.studioContentTypes.find(
      (entry) => entry.contentType === contentType
    );
    if (!definition?.detailPath) return { kind: 'unresolved' };
    const url = new URL(context.request.url);
    url.pathname = `/api/v1/mainserver/${binding.collectionSegment}/${encodeURIComponent(candidate.id)}`;
    url.search = '';
    const headers = new Headers(context.request.headers);
    headers.delete('content-length');
    headers.delete('content-type');
    headers.set('X-SVA-Acting-Principal-Type', principal);
    const response = await dispatchSearchRead(
      binding.upstreamModel,
      new Request(url, { method: 'GET', headers, signal: context.request.signal })
    );
    if (response?.status === 403) {
      return resolveDeniedCandidate(query, candidate);
    }
    if (!response?.ok) return { kind: 'unresolved' };
    const payload: unknown = await response.json();
    const data = record(record(payload)?.data);
    if (!data || data.visible === false || data.status === 'draft' || data.status === 'archived')
      return { kind: 'unresolved' };
    // GenericItem classification must still match the actual read, even after an upstream update.
    if (
      candidate.model === 'GenericItem' &&
      typeof data.genericType === 'string' &&
      (studioMainserverGenericTypeRegistry.get(data.genericType) ??
        'generic-items.generic-item') !== contentType
    )
      return { kind: 'unresolved' };
    const id = string(data.id);
    if (!id) return { kind: 'unresolved' };
    const document = mapDocument(
      { ...(source ?? data), id },
      contentType,
      definition.detailPath.replace('$id', encodeURIComponent(id))
    );
    return { kind: 'allowed', document };
  } catch {
    return { kind: 'unresolved' };
  }
};

export const resolveSearchCandidate = async (
  context: SearchUserContext,
  query: SearchQuery,
  candidate: SearchCandidate
): Promise<SearchResolution> => {
  if (!principalsByRequest.has(context.request)) await contextStamp(context);
  const principals = principalsByRequest.get(context.request);
  if (!principals) return { kind: 'unresolved' };
  let resolution: SearchResolution = { kind: 'unresolved' };
  let complete = principals.complete;
  for (const principal of principals.sources) {
    const result = await resolveSearchCandidateThroughSource(
      context,
      query,
      candidate,
      principal,
      principals.readableTypes
    );
    if (result.kind === 'allowed') return result;
    if (result.kind === 'unresolved') complete = false;
    else resolution = result;
  }
  return complete ? resolution : { kind: 'unresolved' };
};

/** Re-authenticate after the scan, including current effective permissions and organization. */
const contextStamp = async (context: SearchUserContext): Promise<string | null> => {
  const instanceId = context.actor.instanceId;
  if (!instanceId) return null;
  let stamp: string | null = null;
  await withAuthenticatedUser(context.request, async (current) => {
    if (
      current.user.id !== context.actor.id ||
      current.user.instanceId !== context.actor.instanceId ||
      current.activeOrganizationId !== context.activeOrganizationId ||
      current.sessionId !== context.sessionId
    )
      return new Response(null, { status: 409 });
    const permissions = await resolveEffectivePermissions({
      instanceId,
      keycloakSubject: current.user.id,
      organizationId: current.activeOrganizationId,
    });
    const independent =
      readMainserverScopeResolverMode() === 'automatic' && Boolean(current.activeOrganizationId);
    const choices = independent
      ? resolveMainserverEditorialPrincipals(current.activeOrganizationId)
      : [undefined];
    const credentials = await Promise.allSettled(
      choices.map((actingPrincipalType) =>
        readEffectiveSvaMainserverCredentialsWithStatus({
          instanceId,
          keycloakSubject: current.user.id,
          activeOrganizationId: current.activeOrganizationId,
          ...(actingPrincipalType ? { actingPrincipalType, editorialRead: true } : {}),
        })
      )
    );
    const sources = credentials.flatMap((result) =>
      result.status === 'fulfilled' && result.value.status === 'ok' ? [result.value] : []
    );
    if (permissions.ok && sources.length) {
      const complete = sources.length === choices.length;
      const readActions = new Set(
        permissions.permissions
          .filter(({ action, resourceType }) => resourceType === action.split('.')[0])
          .map(({ action }) => action)
      );
      const readableTypes = await Promise.all(
        mainserverContentBindings
          .filter((binding) => 'upstreamModel' in binding && readActions.has(binding.readAction))
          .map(async (binding) => {
            if ('readModuleId' in binding) {
              const access = await readConfiguredPluginTenantAccess(instanceId, binding.readModuleId);
              if (!access.allowed) return undefined;
            }
            return binding.contentType;
          })
      );
      if (!principalsByRequest.has(context.request)) {
        principalsByRequest.set(context.request, {
          sources: sources.map(({ source }) => source),
          readableTypes: new Set(readableTypes.filter((type) => type !== undefined)),
          complete,
        });
      }
      stamp = JSON.stringify([
        permissions.permissions,
        readableTypes,
        complete,
        sources.map(({ source, organizationId, credentialFingerprint }) => [
          source,
          organizationId,
          credentialFingerprint,
        ]),
      ]);
    }
    return new Response(null, { status: permissions.ok ? 204 : 503 });
  });
  return stamp;
};
export const searchMainserverHost: SearchHost = {
  loadGraphqlUrl: async (instanceId) => {
    const { loadSvaMainserverSettings } = await import('@sva/sva-mainserver/server');
    const config = await loadSvaMainserverSettings(instanceId);
    return config?.enabled ? config.graphqlBaseUrl : null;
  },
  loadInterfaceConnection: async (instanceId, graphqlUrl) => {
    const [instance, entry] = await Promise.all([
      loadInstanceById(instanceId),
      loadDefaultExternalInterfaceRecord(instanceId, 'meilisearch'),
    ]);
    if (!instance?.assignedModules.includes('search')) return null;
    if (!entry) return hasLegacyMeilisearchSource(instanceId) ? undefined : null;
    if (
      entry.ownerKind !== 'host' ||
      !entry.enabled ||
      entry.visibleStatus !== 'ok' ||
      entry.publicConfig.graphqlBaseUrl !== graphqlUrl
    )
      return null;
    const config = meilisearchPublicConfigSchema.safeParse(entry.publicConfig);
    if (!config.success) return null;
    const key = parseSecretConfig(entry.secretConfigCiphertext, entry.id).apiKey;
    return key
      ? {
          url: config.data.origin,
          key,
          environment: config.data.environment,
          municipalityIds: config.data.municipalityIds.split(',').map(Number),
        }
      : null;
  },
  readReferences: readSearchReferences,
  handleReferences: handleSearchReferences,
  fetchSearch: fetchPublicHttps,
  resolve: resolveSearchCandidate,
  contextStamp,
};
