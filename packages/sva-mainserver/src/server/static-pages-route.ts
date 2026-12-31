import { randomUUID } from 'node:crypto';
import {
  loadStaticPageOwnership,
  readConfiguredPluginTenantAccess,
  recordStaticPageMutation,
  resolveActorAccountIdWithProvision,
  transferStaticPageOwnership,
  validateCsrf,
  withAuthenticatedUser,
  withExternalContentMutationLock,
} from '@sva/auth-runtime/server';
import { sanitizeRichTextHtml } from '@sva/core/rich-text-html';
import { createSdkLogger } from '@sva/server-runtime';
import { z } from 'zod';
import { loadSvaMainserverConnection } from './config-store.js';
import { getSvaMainserverStaticPage, listSvaMainserverStaticPages } from './service.js';
import { staticPageCommandSchema } from './service-internals/service-static-pages.js';
import { readStaticPages } from './static-pages-route-read.js';
import {
  authorizeStaticPage,
  completeStaticPageOwnership,
  hasTransferVariants,
  exactStaticPageOwnership,
  staticPageSourceId,
  type StaticPageOwnership,
} from './static-pages-state.js';
import { canUpdateFamily, writeStaticPage } from './static-pages-write.js';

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
type TransferTarget = z.output<typeof targetSchema>;

const matchingFamily = (
  list: Awaited<ReturnType<typeof listSvaMainserverStaticPages>>,
  name: string
) => list.filter((entry) => entry.name === name);

const isCreate = <T extends { action: string } | TransferTarget>(data: T) =>
  'action' in data && data.action === 'create';

const hasConflictingCase = (pages: readonly { name: string }[], name: string) =>
  pages.some((page) => page.name.toLowerCase() === name && page.name !== name);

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

async function loadStaticPageForMutation(connection: Connection, routeId: string | undefined) {
  const personalSource =
    routeId && connection.activeOrganizationId
      ? ({ ...connection, actingPrincipalType: 'user', editorialRead: true } as const)
      : undefined;
  let readSource = connection;
  let entry = null;
  if (routeId) {
    try {
      entry = await getSvaMainserverStaticPage(connection, routeId);
    } catch (error) {
      if (!personalSource) throw error;
      entry = await getSvaMainserverStaticPage(personalSource, routeId);
      if (!entry) throw error;
      readSource = personalSource;
    }
    if (!entry && personalSource) {
      entry = await getSvaMainserverStaticPage(personalSource, routeId);
      if (entry) readSource = personalSource;
    }
  }
  return { entry, readSource };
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
  const readAccess = await authorizeStaticPage(ctx, 'read', routeId, undefined, true);
  if (!readAccess.ok) return new Response(null, { status: readAccess.status });
  const { entry, readSource } = await loadStaticPageForMutation(connection, routeId);
  const name = entry?.name ?? ('action' in data && data.action === 'create' ? data.name : null);
  if (!name) return new Response(null, { status: 404 });
  const sourceEntityId = staticPageSourceId(connection.interfaceId, name);
  return withExternalContentMutationLock({
    instanceId: connection.instanceId,
    referenceId: sourceEntityId,
    execute: async () => {
      const current = routeId ? await getSvaMainserverStaticPage(readSource, routeId) : null;
      if (routeId && current?.name !== name) return new Response(null, { status: 409 });

      const pages = await listSvaMainserverStaticPages(readSource);
      if (isCreate(data) && hasConflictingCase(pages, name)) {
        return json({ status: 'conflict' });
      }
      const family = matchingFamily(pages, name);
      const identity = { instanceId: connection.instanceId, sourceEntityId };
      const ownership = await loadStaticPageOwnership(identity);
      if (current) {
        const access = await authorizeStaticPage(
          ctx,
          'read',
          current.id,
          exactStaticPageOwnership(ownership, current.id)
        );
        if (!access.ok) return new Response(null, { status: access.status });
      }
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
  ownership: StaticPageOwnership,
  target: TransferTarget
) {
  const access = await authorizeStaticPage(
    ctx,
    'transfer',
    ownership?.id ?? current.id,
    completeStaticPageOwnership(family, ownership)
  );
  if (!access.ok) return new Response(null, { status: access.status });
  if (!(await canUpdateFamily(ctx, family, ownership))) return new Response(null, { status: 403 });
  const variantIds = family.map((item) => item.id);
  if (!hasTransferVariants(variantIds, current.id, ownership)) {
    return new Response(null, { status: 409 });
  }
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

async function invalidateAfterConfirmedMutation(
  response: Response,
  instanceId: string,
  invalidate: (instanceId: string) => Promise<void>
) {
  const { data } = (await response.clone().json()) as { data: { status?: string } };
  if (data.status !== 'saved' && data.status !== 'deleted') return;
  try {
    await invalidate(instanceId);
    response.headers.set('X-SVA-Projection-Status', 'pending');
  } catch {
    response.headers.set('X-SVA-Projection-Status', 'reconciliation_required');
    logger.warn('Static page list could not be invalidated');
  }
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
      if (request.method === 'GET') return await readStaticPages(request, ctx, connection, id, subroute);
      const response = await mutate(request, ctx, connection, id, subroute === 'transfer');
      if (onConfirmedMutation && !subroute && response.ok) {
        await invalidateAfterConfirmedMutation(response, instanceId, onConfirmedMutation);
      }
      return response;
    } catch {
      logger.warn('Static page operation failed', { operation: request.method });
      return new Response(null, { status: 502 });
    }
  });
}
