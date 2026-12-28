import {
  authorizeMainserverDataProviderAccess,
  authorizeMainserverDataProviderAccessBatch,
  readMainserverScopeResolverMode,
  resolveEffectivePermissions,
  resolveMainserverEditorialPrincipals,
} from '@sva/auth-runtime/server';

import { SvaMainserverError } from './errors.js';
import { errorJson } from './content-route-core.js';
import {
  MAINSERVER_ACTING_PRINCIPAL_HEADER,
  editorialReadEvidence,
  type EditorialReadEvidence,
} from './content-route-context.js';
import { toMainserverErrorResponse } from './mainserver-error-response.js';
import { resolveMainserverResourceActorOrResponse } from './mutation-principal-actor.js';
import type {
  DataProviderBearingItem,
  MainserverMutationActor,
} from './mutation-principal-types.js';
import { selectMainserverActionAccessScopePermissions } from './mutation-principal-permission-scope.js';

export type MainserverResourceAccess = Readonly<Record<string, boolean>>;

type ReadableDetail = {
  response: Response;
  resource: NonNullable<EditorialReadEvidence['resource']>;
};

const matchesVerifiedOwner = (
  previous: ReadableDetail,
  evidence: EditorialReadEvidence
): boolean => {
  const { resource, credentialProviderId } = evidence;
  return Boolean(
    resource &&
    resource.type === previous.resource.type &&
    resource.id === previous.resource.id &&
    resource.providerId === previous.resource.providerId &&
    resource.providerId === credentialProviderId
  );
};

const withEditorialSource = (original: Request, source: 'organization' | 'user') => {
  const headers = new Headers(original.headers);
  headers.set(MAINSERVER_ACTING_PRINCIPAL_HEADER, source);
  // srvx NodeRequest does not carry the native Fetch private state needed for cloning.
  return new Request(original.url, { method: original.method, headers, signal: original.signal });
};

const failurePriority = (status: number) => {
  if (status >= 500) return 3;
  if (status === 404) return 0;
  if (status === 403) return 1;
  return 2;
};

const readFromEditorialSources = async (
  original: Request,
  sources: readonly ('organization' | 'user' | undefined)[],
  read: (request: Request) => Promise<Response | undefined>
): Promise<Response | undefined> => {
  let readable: ReadableDetail | undefined;
  let failure: Response | undefined;
  for (const source of sources) {
    const evidence: EditorialReadEvidence = {};
    const request = source ? withEditorialSource(original, source) : original;
    editorialReadEvidence.set(request, evidence);
    const response = await read(request).catch((error: unknown) =>
      toMainserverErrorResponse(error, 'Der Mainserver-Inhalt konnte nicht geladen werden.')
    );
    if (!response) continue;
    if (response.ok) {
      // Only expose evidence from successful reads of one unambiguous resource.
      const current = evidence.resource;
      if (
        readable &&
        (!current ||
          current.id !== readable.resource.id ||
          current.type !== readable.resource.type ||
          current.providerId !== readable.resource.providerId ||
          current.instanceId !== readable.resource.instanceId)
      ) {
        editorialReadEvidence.delete(original);
      } else {
        editorialReadEvidence.set(original, evidence);
      }
    }
    if (response.ok && source) {
      response.headers.set(MAINSERVER_ACTING_PRINCIPAL_HEADER, source);
      const { resource, credentialProviderId } = evidence;
      if (readable) return matchesVerifiedOwner(readable, evidence) ? response : readable.response;
      if (!resource || !credentialProviderId || resource.providerId === credentialProviderId)
        return response;
      readable = { response, resource };
      continue;
    }
    if (response.ok || sources.length === 1) return response;
    if (!failure || failurePriority(response.status) > failurePriority(failure.status)) {
      failure = response;
    }
  }
  return readable?.response ?? failure;
};

export const readMainserverResourceFromEditorialSources = (
  input: Parameters<typeof resolveMainserverResourceActorOrResponse>[0],
  sources: readonly ('organization' | 'user' | undefined)[],
  read: (actor: MainserverMutationActor) => Promise<Response>
): Promise<Response | undefined> =>
  readFromEditorialSources(input.request, sources, async (request) => {
    const actor = await resolveMainserverResourceActorOrResponse({ ...input, request });
    if (!actor || actor instanceof Response) return actor;
    return read(actor);
  });

export const readMainserverDetailObservation = (request: Request) =>
  editorialReadEvidence.get(request)?.resource;

export const readMainserverEditorialDetail = async (
  request: Request,
  activeOrganizationId: string | undefined,
  read: (request: Request) => Promise<Response>
): Promise<Response> => {
  if (readMainserverScopeResolverMode() !== 'automatic') return read(request);

  const result = await readFromEditorialSources(
    request,
    request.headers.has(MAINSERVER_ACTING_PRINCIPAL_HEADER)
      ? [undefined]
      : resolveMainserverEditorialPrincipals(activeOrganizationId),
    read
  );
  return result ?? errorJson(404, 'not_found', 'Der Mainserver-Inhalt wurde nicht gefunden.');
};

type AccessCheckedItem = Readonly<{
  id: string;
  dataProvider?: Readonly<{ id?: string }> | null;
}>;

type ResourceAccessScope = Readonly<{
  actor: MainserverMutationActor;
  actions: readonly string[];
  contentType: string;
  requireAllScopeActions?: readonly string[];
  forceExactScopeActions?: readonly string[];
}>;

type ActorPermissions = Extract<
  Awaited<ReturnType<typeof resolveEffectivePermissions>>,
  { ok: true }
>['permissions'];

const denyAll = (actions: readonly string[]): MainserverResourceAccess =>
  Object.fromEntries(actions.map((action) => [action, false]));

const loadActorPermissions = async (
  actor: MainserverMutationActor
): Promise<ActorPermissions | undefined> => {
  const permissions = await resolveEffectivePermissions({
    instanceId: actor.instanceId,
    keycloakSubject: actor.keycloakSubject,
    ...(actor.activeOrganizationId ? { organizationId: actor.activeOrganizationId } : {}),
  });
  return permissions.ok ? permissions.permissions : undefined;
};

/** Builds the item-independent authorization context of one action, or `undefined` if it is denied upfront. */
const buildActionContext = (
  input: ResourceAccessScope,
  permissions: ActorPermissions,
  action: string
) => {
  const requireAllScope = input.requireAllScopeActions?.includes(action) === true;
  const actionPermissions = requireAllScope
    ? selectMainserverActionAccessScopePermissions(
        permissions,
        action,
        action.split('.')[0] || 'content',
        'all'
      )
    : permissions;
  if (requireAllScope && actionPermissions.length === 0) return undefined;
  const { actor } = input;
  return {
    instanceId: actor.instanceId,
    keycloakSubject: actor.keycloakSubject,
    actorAccountId: actor.actorAccountId,
    actingPrincipalType: actor.mutationPrincipalContext.actingPrincipalType,
    credentialFingerprint: actor.mutationPrincipalContext.credentialFingerprint,
    ...(actor.mutationPrincipalContext.contentAuthorPolicy
      ? { contentAuthorPolicy: actor.mutationPrincipalContext.contentAuthorPolicy }
      : {}),
    ...(actor.activeOrganizationId ? { activeOrganizationId: actor.activeOrganizationId } : {}),
    action,
    ...(actor.editorialRead && action.endsWith('.read') ? { editorialRead: true as const } : {}),
    contentType: input.contentType,
    permissions: actionPermissions,
    forceExactScopeAuthorization: true,
  };
};

const readDataProviderId = (item: AccessCheckedItem | undefined): string =>
  item?.dataProvider?.id?.trim() ?? '';

type ResourceAccessFailure = 'database_unavailable' | 'identity_provider_unavailable';

const isResourceAccessFailure = (reason: string): reason is ResourceAccessFailure =>
  reason === 'database_unavailable' || reason === 'identity_provider_unavailable';

const unavailableResourceAccess = (code: ResourceAccessFailure) =>
  new SvaMainserverError({
    code,
    statusCode: 503,
    message: 'Der Inhaltszugriff konnte vorübergehend nicht geprüft werden.',
  });

export const resolveMainserverResourceAccess = async (
  input: ResourceAccessScope &
    Readonly<{
      contentId?: string;
      item: DataProviderBearingItem | undefined;
      /** Preserve a temporary failure for the action required to return this response. */
      requiredAction?: string;
    }>
): Promise<MainserverResourceAccess> => {
  const permissions = await loadActorPermissions(input.actor);
  if (!permissions) {
    if (input.requiredAction) throw unavailableResourceAccess('database_unavailable');
    return denyAll(input.actions);
  }

  const decisions = await Promise.all(
    input.actions.map(async (action) => {
      const context = buildActionContext(input, permissions, action);
      if (!context) return [action, false] as const;
      const decision = await authorizeMainserverDataProviderAccess({
        ...context,
        contentId: input.contentId ?? input.item?.id,
        dataProviderId: readDataProviderId(input.item),
      });
      if (action === input.requiredAction && isResourceAccessFailure(decision.reason)) {
        throw unavailableResourceAccess(decision.reason);
      }
      return [action, decision.allowed] as const;
    })
  );
  const access = Object.fromEntries(decisions);
  const evidence = editorialReadEvidence.get(input.actor);
  const providerId = readDataProviderId(input.item);
  if (
    evidence &&
    input.requiredAction &&
    access[input.requiredAction] &&
    input.item?.id &&
    providerId
  ) {
    const updatedAt = 'updatedAt' in input.item ? input.item.updatedAt : undefined;
    evidence.resource = {
      type: input.contentType,
      id: input.item.id,
      providerId,
      ...(input.item.dataProvider?.name?.trim()
        ? { providerName: input.item.dataProvider.name.trim() }
        : {}),
      instanceId: input.actor.instanceId,
      ...(typeof updatedAt === 'string' ? { updatedAt } : {}),
    };
  }
  return access;
};

/**
 * List variant of `resolveMainserverResourceAccess`: returns the items for which every action is
 * allowed. Actor permissions and bindings are loaded at most once per request, and only when an
 * item needs them.
 */
export const filterMainserverItemsByResourceAccess = async <TItem extends AccessCheckedItem>(
  input: ResourceAccessScope & Readonly<{ items: readonly TItem[] }>
): Promise<TItem[]> => {
  if (input.items.length === 0) return [];
  const permissions = await loadActorPermissions(input.actor);
  if (!permissions) throw unavailableResourceAccess('database_unavailable');

  const checks = [];
  for (const action of input.actions) {
    const context = buildActionContext(input, permissions, action);
    if (!context) return [];
    checks.push(context);
  }
  const decisions = await authorizeMainserverDataProviderAccessBatch({
    checks,
    targets: input.items.map((item) => ({
      dataProviderId: readDataProviderId(item),
      contentId: item.id,
    })),
  });
  const failure = decisions
    .flatMap((checks) => checks.map(({ reason }) => reason))
    .find(isResourceAccessFailure);
  if (failure) throw unavailableResourceAccess(failure);
  return input.items.filter((_, index) =>
    decisions.every((checkDecisions) => checkDecisions[index]?.allowed === true)
  );
};

/** Collection preflight defers ownership to the same principal that loaded the page. */
export const readScopedMainserverPage = async <T extends { data: readonly AccessCheckedItem[] }>(
  input: Parameters<typeof resolveMainserverResourceActorOrResponse>[0],
  contentType: string,
  action: string,
  load: (actor: MainserverMutationActor) => Promise<T>
): Promise<T | Response> => {
  const actor = await resolveMainserverResourceActorOrResponse({
    ...input,
    useDefaultReadPrincipal: true,
  });
  if (!actor) return errorJson(403, 'forbidden', 'forbidden');
  if (actor instanceof Response) return actor;
  const page = await load(actor);
  const data = await filterMainserverItemsByResourceAccess({
    actor,
    contentType,
    actions: [action],
    items: page.data,
  });
  return { ...page, data };
};
