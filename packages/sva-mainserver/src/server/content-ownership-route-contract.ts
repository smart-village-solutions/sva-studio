import {
  resolveContentRecordActions,
  readConfiguredPluginTenantAccess,
  resolveActorInfo,
  type AuthenticatedRequestContext,
} from '@sva/auth-runtime/server';

import {
  CONSTRUCTION_SITES_TYPE,
  CONSTRUCTION_SITES_GENERIC_TYPE,
} from './construction-sites-contract.js';
import { errorJson } from './content-route-core.js';
import { JOBS_TYPE } from './jobs-contract.js';

import {
  resolveMainserverMutationActor,
  resolveMainserverResourceAccess,
  type MainserverMutationActor,
} from './mutation-principal.js';
import type {
  SvaMainserverConnectionInput,
  SvaMainserverGenericTypeOwnership,
  SvaMainserverOwnershipContentType,
  SvaMainserverOwnershipTransferContent,
  SvaMainserverTransferableContentType,
} from '../types.js';
import {
  isSvaMainserverGenericItemProjectionContentType,
  isSvaMainserverOwnershipContentType,
  svaMainserverProjectionContentTypes,
} from '../projection-content-types.js';
import {
  isDedicatedRouteGenericType,
  resolveGenericItemContentType,
} from './service-internals/generic-type-ownership.js';
import {
  getSvaMainserverEvent,
  getSvaMainserverGenericItem,
  getSvaMainserverNews,
  getSvaMainserverPoi,
} from './service.js';

export type SupportedOwnershipContentType = SvaMainserverTransferableContentType;

export type ContentOwnershipRouteMatch = Readonly<{
  contentType: SvaMainserverOwnershipContentType;
  contentId: string;
  operation: 'authorization' | 'targets' | 'transfer';
}>;

export type SupportedContentOwnershipRouteMatch = Omit<ContentOwnershipRouteMatch, 'contentType'> &
  Readonly<{
    contentType: SupportedOwnershipContentType;
    /** The host's generic type registry: decides which GenericItems belong to the content type. */
    genericTypeOwnership: SvaMainserverGenericTypeOwnership;
  }>;

const routePrefix = '/api/v1/mainserver/content-ownership/';

export const matchContentOwnershipRoute = (request: Request): ContentOwnershipRouteMatch | null => {
  const pathname = new URL(request.url).pathname;
  if (!pathname.startsWith(routePrefix)) return null;
  const segments = pathname.slice(routePrefix.length).split('/');
  if (segments.length !== 3) return null;
  const [encodedContentType, encodedContentId, operation] = segments;
  let contentType: string;
  let contentId: string;
  try {
    contentType = decodeURIComponent(encodedContentType ?? '');
    contentId = decodeURIComponent(encodedContentId ?? '');
  } catch {
    return null;
  }
  return isSvaMainserverOwnershipContentType(contentType) &&
    contentId.length > 0 &&
    (operation === 'authorization' || operation === 'targets' || operation === 'transfer')
    ? { contentType, contentId, operation }
    : null;
};

export const readTransferOperationId = (request: Request): string | undefined => {
  if (request.method !== 'GET') return undefined;
  const pathname = new URL(request.url).pathname;
  if (!pathname.startsWith(routePrefix)) return undefined;
  return /^operations\/([A-Za-z0-9][A-Za-z0-9._:-]{7,127})$/.exec(
    pathname.slice(routePrefix.length)
  )?.[1];
};

export type OwnershipTransferAudit = Readonly<{
  coverage: 'studio_mutations';
  sourcePrincipalResolution: 'resolved' | 'unresolved' | 'failed';
  sourcePrincipalType?: 'account' | 'organization';
  sourcePrincipalId?: string;
  targetPrincipalType: 'account' | 'organization';
  targetPrincipalId: string;
  sourceDataProviderId: string;
  targetDataProviderId: string;
  targetBindingVersion: string;
}>;

const ownershipModule = (contentType: ContentOwnershipRouteMatch['contentType']) => {
  if (contentType === JOBS_TYPE) return 'jobs';
  if (contentType === CONSTRUCTION_SITES_TYPE) return 'construction-sites';
};

export const resolveOwnershipRouteActor = async (
  request: Request,
  ctx: AuthenticatedRequestContext,
  contentType: ContentOwnershipRouteMatch['contentType']
): Promise<MainserverMutationActor | Response> => {
  const resolution = await resolveActorInfo(request, ctx, { requireActorMembership: true });
  if ('error' in resolution) return resolution.error;
  const moduleId = ownershipModule(contentType);
  if (moduleId) {
    const access = await readConfiguredPluginTenantAccess(resolution.actor.instanceId, moduleId);
    if (!access.allowed) return errorJson(403, 'forbidden', 'forbidden');
  }
  return resolveMainserverMutationActor({
    request,
    ctx,
    existingContent: true,
    authorizedActor: {
      instanceId: resolution.actor.instanceId,
      keycloakSubject: ctx.user.id,
      ...(ctx.activeOrganizationId ? { activeOrganizationId: ctx.activeOrganizationId } : {}),
    },
  });
};

type TransferableSource =
  (typeof svaMainserverProjectionContentTypes)[SupportedOwnershipContentType]['source'];

const transferContentTypeBySource: Readonly<
  Record<TransferableSource, SvaMainserverOwnershipTransferContent['type']>
> = {
  news: 'news',
  events: 'event',
  poi: 'poi',
  'generic-items': 'generic-item',
};

export const toOwnershipTransferContent = (
  contentType: SupportedOwnershipContentType,
  contentId: string
): SvaMainserverOwnershipTransferContent => ({
  type: transferContentTypeBySource[svaMainserverProjectionContentTypes[contentType].source],
  id: contentId,
});

export const loadOwnershipItem = async (
  connection: SvaMainserverConnectionInput | MainserverMutationActor,
  content: SvaMainserverOwnershipTransferContent
) => {
  switch (content.type) {
    case 'news':
      return getSvaMainserverNews({ ...connection, newsId: content.id });
    case 'event':
      return getSvaMainserverEvent({ ...connection, eventId: content.id });
    case 'poi':
      return getSvaMainserverPoi({ ...connection, poiId: content.id });
    case 'generic-item':
      return getSvaMainserverGenericItem({ ...connection, genericItemId: content.id });
  }
};

export const canTransferOwnershipRecord = async (
  route: SupportedContentOwnershipRouteMatch,
  actor: MainserverMutationActor,
  current: NonNullable<Awaited<ReturnType<typeof loadOwnershipItem>>>,
  resolved: boolean
): Promise<boolean> => {
  const declared = resolveContentRecordActions(route.contentType);
  if (!declared?.requiredUpdateAction) return false;
  const actions = [declared.requiredUpdateAction, 'content.transferOwnership'];
  if (!resolved) actions.unshift(declared.requiredReadAction);
  const access = await resolveMainserverResourceAccess({
    actor,
    actions,
    contentType: route.contentType,
    contentId: route.contentId,
    item: current,
    forceExactScopeActions: actions,
    ...(resolved ? {} : { requireAllScopeActions: actions }),
  });
  return actions.every((action) => access[action]);
};

export const canReadOwnershipRecord = async (
  route: SupportedContentOwnershipRouteMatch,
  actor: MainserverMutationActor,
  item: NonNullable<Awaited<ReturnType<typeof loadOwnershipItem>>>
): Promise<boolean> => {
  const action = resolveContentRecordActions(route.contentType)?.requiredReadAction;
  if (!action) return false;
  const access = await resolveMainserverResourceAccess({
    actor,
    actions: [action],
    contentType: route.contentType,
    contentId: route.contentId,
    item,
    forceExactScopeActions: [action],
  });
  return access[action] === true;
};

/** Match the registered editorial type while keeping dedicated content off the generic fallback. */
export const matchesOwnershipContentType = (
  route: Pick<SupportedContentOwnershipRouteMatch, 'contentType' | 'genericTypeOwnership'>,
  item: Awaited<ReturnType<typeof loadOwnershipItem>>
): boolean => {
  if (item === undefined) return false;
  if (!isSvaMainserverGenericItemProjectionContentType(route.contentType)) return true;
  if (!('genericType' in item)) return false;
  if (
    route.contentType === 'generic-items.generic-item' &&
    (isDedicatedRouteGenericType(item.genericType) ||
      item.genericType === CONSTRUCTION_SITES_GENERIC_TYPE)
  ) {
    return false;
  }
  return (
    resolveGenericItemContentType(item.genericType, route.genericTypeOwnership) ===
    route.contentType
  );
};
