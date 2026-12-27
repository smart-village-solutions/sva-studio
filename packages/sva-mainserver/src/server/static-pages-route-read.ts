import {
  listStaticPageOwnershipTargets,
  loadContentOwnerNames,
  loadStaticPageOwnership,
  readMainserverScopeResolverMode,
  resolveMainserverEditorialPrincipals,
  withInstanceScopedDb,
  type AuthenticatedRequestContext,
} from '@sva/auth-runtime/server';
import { getSvaMainserverStaticPage, listSvaMainserverStaticPages } from './service.js';
import {
  authorizeStaticPage,
  completeStaticPageOwnership,
  hasTransferVariants,
  exactStaticPageOwnership,
  staticPageSourceId,
  type StaticPageOwnership,
} from './static-pages-state.js';
import { canUpdateFamily } from './static-pages-write.js';

const json = (data: unknown) =>
  Response.json({ data }, { headers: { 'Cache-Control': 'no-store' } });
type Connection = Parameters<typeof listSvaMainserverStaticPages>[0] & { interfaceId: string };

const listTargets = (request: Request, instanceId: string, ownership: StaticPageOwnership) => {
  const params = new URL(request.url).searchParams;
  return listStaticPageOwnershipTargets(instanceId, {
    type: params.get('type') === 'organization' ? 'organization' : 'account',
    page: Math.max(1, Math.min(1_000, Number(params.get('page')) || 1)),
    pageSize: 20,
    search: params.get('q')?.trim().slice(0, 200) || undefined,
    currentOwner: ownership?.owner,
  });
};

async function readStaticPageCatalogs(connection: Connection, exact: boolean) {
  const sources: readonly Connection[] =
    exact && connection.activeOrganizationId
      ? resolveMainserverEditorialPrincipals(connection.activeOrganizationId).map(
          (actingPrincipalType) => ({
            ...connection,
            actingPrincipalType,
            editorialRead: true as const,
          })
        )
      : [connection];
  const catalogs = await Promise.allSettled(
    sources.map(async (source) => ({ source, pages: await listSvaMainserverStaticPages(source) }))
  );
  const available = catalogs.flatMap((result) =>
    result.status === 'fulfilled' ? [result.value] : []
  );
  const pages = [
    ...new Map(
      available.flatMap(({ pages }) => pages.map((page) => [page.id, page] as const))
    ).values(),
  ];
  return { available, pages, allSourcesAvailable: available.length === sources.length };
}

async function readStaticPageEntry(
  available: Awaited<ReturnType<typeof readStaticPageCatalogs>>['available'],
  allSourcesAvailable: boolean,
  exact: boolean,
  id: string
) {
  const entryResponses = await Promise.allSettled(
    available
      .filter(({ pages }) => !exact || pages.some((page) => page.id === id))
      .map(({ source }) => getSvaMainserverStaticPage(source, id))
  );
  const entry = entryResponses.flatMap((result) =>
    result.status === 'fulfilled' && result.value ? [result.value] : []
  )[0];
  if (entry) return entry;
  return new Response(null, {
    status:
      !allSourcesAvailable || entryResponses.some((result) => result.status === 'rejected')
        ? 503
        : 404,
  });
}

const readVariantAccess = (
  ctx: AuthenticatedRequestContext,
  family: Awaited<ReturnType<typeof listSvaMainserverStaticPages>>,
  ownership: StaticPageOwnership
) =>
  Promise.all(
    family.map(async (item) => ({
      item,
      readable: (
        await authorizeStaticPage(
          ctx,
          'read',
          item.id,
          exactStaticPageOwnership(ownership, item.id)
        )
      ).ok,
      canDelete: (
        await authorizeStaticPage(
          ctx,
          'delete',
          item.id,
          exactStaticPageOwnership(ownership, item.id)
        )
      ).ok,
    }))
  );

const transferDenial = (
  complete: boolean,
  transfer: Awaited<ReturnType<typeof authorizeStaticPage>>,
  familyCanUpdate: boolean
) => {
  if (!complete) return new Response(null, { status: 409 });
  if (!transfer.ok) return new Response(null, { status: transfer.status });
  return familyCanUpdate ? null : new Response(null, { status: 403 });
};

export async function readStaticPages(
  request: Request,
  ctx: AuthenticatedRequestContext,
  connection: Connection,
  id: string | undefined,
  subroute: string | undefined
) {
  const exact = readMainserverScopeResolverMode() === 'automatic';
  const access = await authorizeStaticPage(ctx, 'read', exact ? undefined : id, undefined, true);
  if (!access.ok) return new Response(null, { status: access.status });
  const { available, pages, allSourcesAvailable } = await readStaticPageCatalogs(connection, exact);
  if (!available.length) return new Response(null, { status: 503 });
  if (!id) return readStaticPageList(ctx, connection, pages);
  const entry = await readStaticPageEntry(available, allSourcesAvailable, exact, id);
  if (entry instanceof Response) return entry;
  const family = pages.filter((page) => page.name === entry.name);
  const ownership = await loadStaticPageOwnership({
    instanceId: connection.instanceId,
    sourceEntityId: staticPageSourceId(connection.interfaceId, entry.name),
  });
  const read = await authorizeStaticPage(ctx, 'read', id, exactStaticPageOwnership(ownership, id));
  if (!read.ok) return new Response(null, { status: read.status });
  const familyOwnership = completeStaticPageOwnership(family, ownership);
  const transfer = await authorizeStaticPage(ctx, 'transfer', ownership?.id ?? id, familyOwnership);
  const familyCanUpdate = await canUpdateFamily(ctx, family, ownership);
  const complete = hasTransferVariants(
    family.map(({ id }) => id),
    id,
    ownership
  );
  if (subroute === 'targets') {
    const denial = transferDenial(complete, transfer, familyCanUpdate);
    if (denial) return denial;
    return json(await listTargets(request, connection.instanceId, ownership));
  }
  const [update, create, variants] = await Promise.all([
    authorizeStaticPage(ctx, 'update', id, exactStaticPageOwnership(ownership, id)),
    authorizeStaticPage(ctx, 'create'),
    readVariantAccess(ctx, family, ownership),
  ]);
  return json({
    ...entry,
    variants: variants
      .filter(({ readable }) => readable)
      .map(({ item, canDelete }) => ({ ...item, canDelete })),
    canUpdate: update.ok,
    canCopy: create.ok && update.ok && familyCanUpdate && entry.canCopySource,
    canTransfer: complete && transfer.ok && familyCanUpdate,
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

async function readStaticPageList(
  ctx: AuthenticatedRequestContext,
  connection: Connection,
  pages: Awaited<ReturnType<typeof listSvaMainserverStaticPages>>
) {
  const familyOwnership = new Map<string, ReturnType<typeof loadStaticPageOwnership>>();
  const visiblePages = (
    await Promise.all(
      pages.map(async (page) => {
        let ownership = familyOwnership.get(page.name);
        if (!ownership) {
          ownership = loadStaticPageOwnership({
            instanceId: connection.instanceId,
            sourceEntityId: staticPageSourceId(connection.interfaceId, page.name),
          });
          familyOwnership.set(page.name, ownership);
        }
        const access = await authorizeStaticPage(
          ctx,
          'read',
          page.id,
          exactStaticPageOwnership(await ownership, page.id)
        );
        return access.ok ? [page] : [];
      })
    )
  ).flat();
  if (visiblePages.length === 0) return json(visiblePages);
  const variants = visiblePages.map((page) => ({
    id: page.id,
    sourceId: staticPageSourceId(connection.interfaceId, page.name),
  }));
  const names = await withInstanceScopedDb(connection.instanceId, (client) =>
    loadContentOwnerNames(client, connection.instanceId, [], variants)
  );
  return json(visiblePages.map((page) => ({ ...page, ownerDisplayName: names.get(page.id) })));
}
