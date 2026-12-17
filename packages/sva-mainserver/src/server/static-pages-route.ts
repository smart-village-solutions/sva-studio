import { randomUUID } from 'node:crypto';
import {
  listStaticPageOwnershipTargets,
  loadContentOwnerNames,
  loadStaticPageOwnership,
  readConfiguredPluginTenantAccess,
  recordStaticPageMutation,
  resolveActorAccountIdWithProvision,
  transferStaticPageOwnership,
  validateCsrf,
  withAuthenticatedUser,
  withExternalContentMutationLock,
  withInstanceScopedDb,
} from '@sva/auth-runtime/server';
import { sanitizeRichTextHtml } from '@sva/core/rich-text-html';
import { createSdkLogger } from '@sva/server-runtime';
import { z } from 'zod';
import { loadSvaMainserverConnection } from './config-store.js';
import { getSvaMainserverStaticPage, listSvaMainserverStaticPages } from './service.js';
import { staticPageCommandSchema } from './service-internals/service-static-pages.js';
import { authorizeStaticPage, staticPageSourceId } from './static-pages-state.js';
import { writeStaticPage, canUpdateFamily, exactOwnership } from './static-pages-write.js';

const routePattern =
  /^\/api\/v1\/mainserver\/static-pages(?:\/([1-9]\d*)(?:\/(targets|transfer))?)?$/;
const previewPath = '/api/v1/mainserver/static-pages/preview';
const previewSchema = z.strictObject({ content: z.string().max(65_535) });
const logger = createSdkLogger({ component: 'static-pages' });
const targetSchema = z.strictObject({ type: z.enum(['account', 'organization']), id: z.uuid() });
const json = (data: unknown) =>
  Response.json({ data }, { headers: { 'Cache-Control': 'no-store' } });
type RequestContext = Parameters<Parameters<typeof withAuthenticatedUser>[1]>[0];
type Connection = Parameters<typeof listSvaMainserverStaticPages>[0] & { interfaceId: string };
type Entry = NonNullable<Awaited<ReturnType<typeof getSvaMainserverStaticPage>>>;
type Ownership = Awaited<ReturnType<typeof loadStaticPageOwnership>>;
type TransferTarget = z.output<typeof targetSchema>;

const matchingFamily = (
  list: Awaited<ReturnType<typeof listSvaMainserverStaticPages>>,
  name: string
) => list.filter((entry) => entry.name === name);

const isCreate = <T extends { action: string } | TransferTarget>(data: T) =>
  'action' in data && data.action === 'create';

const hasConflictingCase = (pages: readonly { name: string }[], name: string) =>
  pages.some((page) => page.name.toLowerCase() === name && page.name !== name);

const completeOwnership = (family: readonly { id: string }[], ownership: Ownership) =>
  family.every((item) => ownership?.variantIds.includes(item.id)) ? ownership : undefined;

const listTargets = (request: Request, instanceId: string, ownership: Ownership) => {
  const params = new URL(request.url).searchParams;
  return listStaticPageOwnershipTargets(instanceId, {
    type: params.get('type') === 'organization' ? 'organization' : 'account',
    page: Math.max(1, Math.min(1_000, Number(params.get('page')) || 1)),
    pageSize: 20,
    search: params.get('q')?.trim().slice(0, 200) || undefined,
    currentOwner: ownership?.owner,
  });
};

async function read(
  request: Request,
  ctx: RequestContext,
  connection: Connection,
  id: string | undefined,
  subroute: string | undefined
) {
  const access = await authorizeStaticPage(ctx, 'read', id);
  if (!access.ok) return new Response(null, { status: access.status });
  const pages = await listSvaMainserverStaticPages(connection);
  if (!id) {
    if (pages.length === 0) return json(pages);
    const variants = pages.map((page) => ({
      id: page.id,
      sourceId: staticPageSourceId(connection.interfaceId, page.name),
    }));
    const names = await withInstanceScopedDb(connection.instanceId, (client) =>
      loadContentOwnerNames(client, connection.instanceId, [], variants)
    );
    return json(pages.map((page) => ({ ...page, ownerDisplayName: names.get(page.id) })));
  }
  const entry = await getSvaMainserverStaticPage(connection, id);
  if (!entry) return new Response(null, { status: 404 });
  const family = matchingFamily(pages, entry.name);
  const ownership = await loadStaticPageOwnership({
    instanceId: connection.instanceId,
    sourceEntityId: staticPageSourceId(connection.interfaceId, entry.name),
  });
  const familyOwnership = completeOwnership(family, ownership);
  const transfer = await authorizeStaticPage(ctx, 'transfer', ownership?.id ?? id, familyOwnership);
  if (subroute === 'targets') {
    return transfer.ok
      ? json(await listTargets(request, connection.instanceId, ownership))
      : new Response(null, { status: transfer.status });
  }
  const [update, create, familyCanUpdate, variants] = await Promise.all([
    authorizeStaticPage(ctx, 'update', id, exactOwnership(ownership, id)),
    authorizeStaticPage(ctx, 'create'),
    canUpdateFamily(ctx, family, ownership),
    Promise.all(
      family.map(async (item) => ({
        ...item,
        canDelete: (
          await authorizeStaticPage(ctx, 'delete', item.id, exactOwnership(ownership, item.id))
        ).ok,
      }))
    ),
  ]);
  return json({
    ...entry,
    variants,
    canUpdate: update.ok,
    canCopy: create.ok && update.ok && familyCanUpdate && entry.canCopySource,
    canTransfer: transfer.ok,
    owner: familyOwnership?.owner ?? null,
    ownerDisplayName: familyOwnership?.ownerDisplayName ?? null,
    historyId: ownership?.id ?? null,
    scopeKey: [
      connection.instanceId,
      connection.activeOrganizationId ?? '',
      staticPageSourceId(connection.interfaceId, entry.name),
    ].join(':'),
  });
}

async function parseMutation(request: Request, id: string | undefined, transfer: boolean) {
  const payload: unknown = await request.json().catch(() => undefined);
  if (transfer) return targetSchema.safeParse(payload);
  const action =
    request.method === 'POST' ? 'create' : request.method === 'PATCH' ? 'update' : 'delete';
  return staticPageCommandSchema.safeParse({
    ...(payload && typeof payload === 'object' ? payload : {}),
    action,
    ...(id ? { id } : {}),
  });
}

async function mutate(
  request: Request,
  ctx: RequestContext,
  connection: Connection,
  routeId: string | undefined,
  transfer: boolean
) {
  const csrf = validateCsrf(request);
  if (csrf) return csrf;
  const input = await parseMutation(request, routeId, transfer);
  if (!input.success) return new Response(null, { status: 400 });
  const { data } = input;
  const readAccess = await authorizeStaticPage(ctx, 'read', routeId);
  if (!readAccess.ok) return new Response(null, { status: readAccess.status });
  const entry = routeId ? await getSvaMainserverStaticPage(connection, routeId) : null;
  const name = entry?.name ?? ('action' in data && data.action === 'create' ? data.name : null);
  if (!name) return new Response(null, { status: 404 });
  const sourceEntityId = staticPageSourceId(connection.interfaceId, name);
  return withExternalContentMutationLock({
    instanceId: connection.instanceId,
    referenceId: sourceEntityId,
    execute: async () => {
      const current = routeId ? await getSvaMainserverStaticPage(connection, routeId) : null;
      if (routeId && current?.name !== name) return new Response(null, { status: 409 });

      const pages = await listSvaMainserverStaticPages(connection);
      if (isCreate(data) && hasConflictingCase(pages, name)) {
        return json({ status: 'conflict' });
      }
      const family = matchingFamily(pages, name);
      const identity = { instanceId: connection.instanceId, sourceEntityId };
      const ownership = await loadStaticPageOwnership(identity);
      const actorAccountId = await resolveActorAccountIdWithProvision({
        instanceId: connection.instanceId,
        keycloakSubject: connection.keycloakSubject,
        mayProvisionMissingActorMembership: false,
      });
      if (!actorAccountId) return new Response(null, { status: 403 });
      const actor = {
        actorAccountId,
        actorDisplayName: ctx.user.displayName ?? ctx.user.username ?? ctx.user.id,
      };
      if (!('action' in data)) {
        return current
          ? transferOwnership(ctx, identity, actor, current, family, ownership, data)
          : new Response(null, { status: 400 });
      }
      return writeStaticPage(ctx, connection, data, current, family, ownership, {
        ...identity,
        ...actor,
        name,
      });
    },
  });
}

async function transferOwnership(
  ctx: RequestContext,
  identity: { instanceId: string; sourceEntityId: string },
  actor: { actorAccountId: string; actorDisplayName: string },
  current: Entry,
  family: readonly { id: string }[],
  ownership: Ownership,
  target: TransferTarget
) {
  const access = await authorizeStaticPage(
    ctx,
    'transfer',
    ownership?.id ?? current.id,
    completeOwnership(family, ownership)
  );
  if (!access.ok) return new Response(null, { status: access.status });
  const variantIds = family.map((item) => item.id);
  if (!variantIds.includes(current.id)) return new Response(null, { status: 409 });
  if (ownership) {
    await transferStaticPageOwnership({
      instanceId: identity.instanceId,
      ...actor,
      contentId: ownership.id,
      expectedSourcePrincipal: ownership.owner,
      targetPrincipal: target,
      staticPageVariantIds: variantIds,
    });
  } else {
    await recordStaticPageMutation({
      ...identity,
      ...actor,
      name: current.name,
      operation: 'adopt',
      variantId: current.id,
      variantIds,
      version: current.version,
      mutationRef: randomUUID(),
      initialOwner: target,
    });
  }
  return json({ status: 'transferred' });
}

async function preview(request: Request, ctx: RequestContext) {
  const csrf = validateCsrf(request);
  if (csrf) return csrf;
  const access = await authorizeStaticPage(ctx, 'read');
  if (!access.ok) return new Response(null, { status: access.status });
  const result = previewSchema.safeParse(await request.json().catch(() => undefined));
  if (!result.success) return new Response(null, { status: 400 });
  return json({ content: sanitizeRichTextHtml(result.data.content) });
}

export async function dispatchSvaMainserverStaticPagesRequest(
  request: Request,
  onConfirmedMutation?: (instanceId: string) => Promise<void>
): Promise<Response | null> {
  const pathname = new URL(request.url).pathname;
  const isPreview = pathname === previewPath;
  const match = routePattern.exec(pathname);
  if (!match && !isPreview) return null;
  const [, id, subroute] = match ?? [];
  const allowed = isPreview
    ? ['POST']
    : subroute === 'targets'
      ? ['GET']
      : subroute === 'transfer'
        ? ['POST']
        : id
          ? ['GET', 'PATCH', 'DELETE']
          : ['GET', 'POST'];
  if (!allowed.includes(request.method))
    return new Response(null, { status: 405, headers: { Allow: allowed.join(', ') } });

  return withAuthenticatedUser(request, async (ctx) => {
    const instanceId = ctx.user.instanceId;
    if (!instanceId) return new Response(null, { status: 403 });
    const moduleAccess = await readConfiguredPluginTenantAccess(instanceId, 'static-pages');
    if (!moduleAccess.allowed) return new Response(null, { status: 403 });

    try {
      if (isPreview) return await preview(request, ctx);
      const { interfaceId, config: staticPageConfig } =
        await loadSvaMainserverConnection(instanceId);
      const connection = {
        instanceId,
        keycloakSubject: ctx.user.id,
        activeOrganizationId: ctx.activeOrganizationId,
        interfaceId,
        staticPageConfig,
      };
      if (request.method === 'GET') return await read(request, ctx, connection, id, subroute);
      const response = await mutate(request, ctx, connection, id, subroute === 'transfer');
      if (onConfirmedMutation && !subroute && response.ok) {
        const { data } = (await response.clone().json()) as { data: { status?: string } };
        if (data.status === 'saved' || data.status === 'deleted') {
          await onConfirmedMutation(instanceId).catch(() => {
            logger.warn('Static page list could not be invalidated');
          });
        }
      }
      return response;
    } catch {
      logger.warn('Static page operation failed', { operation: request.method });
      return new Response(null, { status: 502 });
    }
  });
}
