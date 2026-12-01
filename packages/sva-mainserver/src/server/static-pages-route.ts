import { randomUUID } from 'node:crypto';
import {
  beginMainserverMutationJournal,
  finalizeMainserverMutationJournal,
  staticPagesContentType,
  listStaticPageOwnershipTargets,
  loadStaticPageOwnership,
  readConfiguredPluginTenantAccess,
  recordStaticPageMutation,
  resolveActorAccountIdWithProvision,
  resolveMutationPrincipalContext,
  transferStaticPageOwnership,
  validateCsrf,
  withAuthenticatedUser,
  withExternalContentMutationLock,
} from '@sva/auth-runtime/server';
import { sanitizeRichTextHtml } from '@sva/core/rich-text-html';
import { createSdkLogger } from '@sva/server-runtime';
import { z } from 'zod';
import { loadSvaMainserverInstanceConfig } from './config-store.js';
import {
  getSvaMainserverStaticPage,
  listSvaMainserverStaticPages,
  mutateSvaMainserverStaticPage,
} from './service.js';
import { staticPageCommandSchema } from './service-internals/service-static-pages.js';
import { authorizeStaticPage, staticPageSourceId } from './static-pages-state.js';

const routePattern =
  /^\/api\/v1\/mainserver\/static-pages(?:\/([1-9]\d*)(?:\/(targets|transfer))?)?$/;
const previewPath = '/api/v1/mainserver/static-pages/preview';
const previewSchema = z.strictObject({ content: z.string().max(65_535) });
const logger = createSdkLogger({ component: 'static-pages' });
const targetSchema = z.strictObject({ type: z.enum(['account', 'organization']), id: z.uuid() });
const json = (data: unknown) =>
  Response.json({ data }, { headers: { 'Cache-Control': 'no-store' } });
type RequestContext = Parameters<Parameters<typeof withAuthenticatedUser>[1]>[0];
type Connection = Parameters<typeof listSvaMainserverStaticPages>[0];
type Entry = NonNullable<Awaited<ReturnType<typeof getSvaMainserverStaticPage>>>;
type Ownership = Awaited<ReturnType<typeof loadStaticPageOwnership>>;
type Command = z.output<typeof staticPageCommandSchema>;

const principalOwner = (
  context: Extract<
    Awaited<ReturnType<typeof resolveMutationPrincipalContext>>,
    { ok: true }
  >['context']
) =>
  ({
    type: context.actingPrincipalType === 'organization' ? 'organization' : 'account',
    id: context.actingPrincipalId,
  }) as const;

const matchingFamily = (
  list: Awaited<ReturnType<typeof listSvaMainserverStaticPages>>,
  name: string
) => list.filter((entry) => entry.name === name);

const exactOwnership = (ownership: Ownership, id: string) =>
  ownership?.variantIds.includes(id) ? ownership : undefined;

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
  if (!id) return json(pages);
  const entry = await getSvaMainserverStaticPage(connection, id);
  if (!entry || !connection.staticPageConfig) return new Response(null, { status: 404 });
  const family = matchingFamily(pages, entry.name);
  const ownership = await loadStaticPageOwnership({
    instanceId: connection.instanceId,
    sourceEntityId: staticPageSourceId(connection.staticPageConfig, entry.name),
  });
  const familyOwnership = family.every((item) => ownership?.variantIds.includes(item.id))
    ? ownership
    : undefined;
  const transfer = await authorizeStaticPage(ctx, 'transfer', ownership?.id ?? id, familyOwnership);
  if (subroute === 'targets') {
    return transfer.ok
      ? json(await listTargets(request, connection.instanceId, familyOwnership))
      : new Response(null, { status: transfer.status });
  }
  const [update, create, variants] = await Promise.all([
    authorizeStaticPage(ctx, 'update', id, exactOwnership(ownership, id)),
    authorizeStaticPage(ctx, 'create'),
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
    canUpdate: update.ok && entry.canEditHtml,
    canCopy: create.ok && update.ok && entry.canEditHtml,
    canTransfer: transfer.ok,
    owner: familyOwnership?.owner ?? null,
    ownerDisplayName: familyOwnership?.ownerDisplayName ?? null,
    historyId: ownership?.id ?? null,
    scopeKey: [
      connection.instanceId,
      connection.activeOrganizationId ?? '',
      staticPageSourceId(connection.staticPageConfig, entry.name),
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
  if (!input.success || !connection.staticPageConfig) return new Response(null, { status: 400 });
  const { data } = input;
  const readAccess = await authorizeStaticPage(ctx, 'read', routeId);
  if (!readAccess.ok) return new Response(null, { status: readAccess.status });
  const entry = routeId ? await getSvaMainserverStaticPage(connection, routeId) : null;
  const name = entry?.name ?? ('action' in data && data.action === 'create' ? data.name : null);
  if (!name) return new Response(null, { status: 404 });
  const sourceEntityId = staticPageSourceId(connection.staticPageConfig, name);
  return withExternalContentMutationLock({
    instanceId: connection.instanceId,
    referenceId: sourceEntityId,
    execute: async () => {
      const current = routeId ? await getSvaMainserverStaticPage(connection, routeId) : null;
      if (routeId && current?.name !== name) return new Response(null, { status: 409 });

      const pages = await listSvaMainserverStaticPages(connection);
      if (
        'action' in data &&
        data.action === 'create' &&
        pages.some((page) => page.name.toLowerCase() === name && page.name !== name)
      ) {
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
      if (!('action' in data) && current) {
        const familyOwnership = family.every((item) => ownership?.variantIds.includes(item.id))
          ? ownership
          : undefined;
        const access = await authorizeStaticPage(
          ctx,
          'transfer',
          ownership?.id ?? current.id,
          familyOwnership
        );
        if (!access.ok) return new Response(null, { status: access.status });
        const variantIds = family.map((item) => item.id);
        if (!variantIds.includes(current.id)) return new Response(null, { status: 409 });
        if (ownership) {
          await transferStaticPageOwnership({
            instanceId: connection.instanceId,
            ...actor,
            contentId: ownership.id,
            expectedSourcePrincipal: ownership.owner,
            targetPrincipal: data,
            staticPageVariantIds: variantIds,
          });
        } else {
          await recordStaticPageMutation({
            ...identity,
            ...actor,
            name,
            operation: 'adopt',
            variantId: current.id,
            variantIds,
            version: current.version,
            mutationRef: randomUUID(),
            initialOwner: data,
          });
        }
        return json({ status: 'transferred' });
      }
      if (!('action' in data)) return new Response(null, { status: 400 });
      return write(ctx, connection, data, current, family, ownership, {
        ...identity,
        ...actor,
        name,
      });
    },
  });
}

async function write(
  ctx: RequestContext,
  connection: Connection,
  command: Command,
  current: Entry | null,
  family: Awaited<ReturnType<typeof listSvaMainserverStaticPages>>,
  ownership: Ownership,
  identity: {
    instanceId: string;
    sourceEntityId: string;
    actorAccountId: string;
    actorDisplayName: string;
    name: string;
  }
) {
  const access = await authorizeStaticPage(
    ctx,
    command.action,
    current?.id,
    current ? exactOwnership(ownership, current.id) : undefined
  );
  if (!access.ok) return new Response(null, { status: access.status });
  if (command.action === 'create' && family.length) {
    const canEdit = await Promise.all(
      family.map((item) =>
        authorizeStaticPage(ctx, 'update', item.id, exactOwnership(ownership, item.id))
      )
    );
    if (canEdit.some((result) => !result.ok)) return new Response(null, { status: 403 });
  }
  const principal = await resolveMutationPrincipalContext({
    ...connection,
    actorAccountId: identity.actorAccountId,
  });
  if (!principal.ok) return new Response(null, { status: 403 });
  const operationExternalId = randomUUID();
  const journal = { instanceId: identity.instanceId, operationExternalId };
  const initialOwner =
    command.action === 'create' && family.length === 0
      ? principalOwner(principal.context)
      : undefined;
  try {
    await beginMainserverMutationJournal({
      ...journal,
      actorAccountId: identity.actorAccountId,
      activeOrganizationId: connection.activeOrganizationId,
      actingPrincipalType: principal.context.actingPrincipalType,
      actingPrincipalId: principal.context.actingPrincipalId,
      credentialSource: principal.context.credentialSource,
      credentialFingerprint: principal.context.credentialFingerprint,
      actionId: 'static-pages.' + command.action,
      contentType: staticPagesContentType,
      contentId: ownership?.id,
      authorizationMode: 'exact',
      resolverMode: 'automatic',
      preimage: {
        sourceEntityId: identity.sourceEntityId,
        name: identity.name,
        version: command.action === 'create' ? (command.version ?? null) : current?.version,
        variantId: current?.id,
        fingerprint: current?.fingerprint,
        variantIds: ownership?.variantIds,
        currentOwner: ownership?.owner,
        initialOwner,
      },
    });
  } catch {
    logger.warn('Static page mutation journal could not be opened', { operationExternalId });
    return json({ status: 'unavailable' });
  }

  const result = await mutateSvaMainserverStaticPage(
    {
      ...connection,
      actingPrincipalType: principal.context.actingPrincipalType,
      credentialFingerprint: principal.context.credentialFingerprint,
    },
    command
  ).catch(() => ({ status: 'unconfirmed' }) as const);
  if (result.status !== 'saved' && result.status !== 'deleted') {
    const unknown = result.status === 'unconfirmed';
    try {
      await finalizeMainserverMutationJournal({
        ...journal,
        providerOutcome: unknown ? 'unknown' : 'failed',
        reconciliationStatus: unknown ? 'reconciliation_required' : 'failed',
        completedSteps: [],
        lastErrorCode: result.status,
      });
    } catch {
      logger.warn('Static page mutation outcome could not be journaled', { operationExternalId });
    }
    return json(result);
  }

  const id = result.status === 'saved' ? result.page.id : result.id;
  const knownIds = (ownership?.variantIds ?? []).filter(
    (variantId) =>
      family.some((item) => item.id === variantId) &&
      !(result.status === 'deleted' && variantId === id)
  );
  if (command.action === 'create' && (initialOwner || (ownership?.owner && knownIds.length))) {
    knownIds.push(id);
  }
  const confirmed = {
    ...journal,
    providerOutcome: 'succeeded' as const,
    completedSteps: ['provider_readback'],
  };
  try {
    await requireJournalUpdate({
      ...confirmed,
      reconciliationStatus: 'reconciliation_required',
      metadata: {
        confirmedVariantId: id,
        confirmedFingerprint: result.status === 'saved' ? result.page.fingerprint : undefined,
        confirmedVariantIds: knownIds,
      },
    });
    if (
      initialOwner &&
      ownership &&
      (ownership.owner?.type !== initialOwner.type || ownership.owner.id !== initialOwner.id)
    ) {
      await transferStaticPageOwnership({
        instanceId: identity.instanceId,
        actorAccountId: identity.actorAccountId,
        actorDisplayName: identity.actorDisplayName,
        contentId: ownership.id,
        expectedSourcePrincipal: ownership.owner,
        targetPrincipal: initialOwner,
        staticPageVariantIds: [id],
      });
    }
    const contentId = await recordStaticPageMutation({
      ...identity,
      operation: command.action,
      variantId: id,
      variantIds: knownIds,
      version: result.status === 'saved' ? result.page.version : (current?.version ?? null),
      mutationRef: operationExternalId,
      initialOwner,
      currentOwner: ownership?.owner,
      currentOwnerDisplayName: ownership?.ownerDisplayName,
    });
    await requireJournalUpdate({
      ...confirmed,
      contentId,
      reconciliationStatus: 'complete',
      completedSteps: [...confirmed.completedSteps, 'studio_metadata'],
    });
  } catch {
    logger.warn('Static page mutation metadata needs reconciliation', { operationExternalId });
    return json({ ...result, reconciliationRequired: true });
  }
  return json(result);
}

async function requireJournalUpdate(
  input: Parameters<typeof finalizeMainserverMutationJournal>[0]
) {
  if (!(await finalizeMainserverMutationJournal(input)))
    throw new Error('static_page_journal_missing');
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
  request: Request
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
      const staticPageConfig = await loadSvaMainserverInstanceConfig(instanceId);
      const connection = {
        instanceId,
        keycloakSubject: ctx.user.id,
        activeOrganizationId: ctx.activeOrganizationId,
        staticPageConfig,
      };
      return await (request.method === 'GET'
        ? read(request, ctx, connection, id, subroute)
        : mutate(request, ctx, connection, id, subroute === 'transfer'));
    } catch {
      logger.warn('Static page operation failed', { operation: request.method });
      return new Response(null, { status: 502 });
    }
  });
}
