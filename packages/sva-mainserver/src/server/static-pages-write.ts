import { randomUUID } from 'node:crypto';
import type { AuthenticatedRequestContext } from '@sva/auth-runtime/server';
import {
  recordStaticPageMutation,
  resolveMutationPrincipalContext,
} from '@sva/auth-runtime/server';
import { createSdkLogger } from '@sva/server-runtime';
import type { z } from 'zod';
import type { staticPageCommandSchema } from './service-internals/service-static-pages.js';
import {
  type getSvaMainserverStaticPage,
  type listSvaMainserverStaticPages,
  mutateSvaMainserverStaticPage,
} from './service.js';
import { authorizeStaticPage, exactStaticPageOwnership, type StaticPageOwnership } from './static-pages-state.js';

const logger = createSdkLogger({ component: 'static-pages' });
const json = (data: unknown) =>
  Response.json({ data }, { headers: { 'Cache-Control': 'no-store' } });
type RequestContext = AuthenticatedRequestContext;
type Connection = Parameters<typeof listSvaMainserverStaticPages>[0];
type Entry = NonNullable<Awaited<ReturnType<typeof getSvaMainserverStaticPage>>>;
type Command = z.output<typeof staticPageCommandSchema>;
type Family = Awaited<ReturnType<typeof listSvaMainserverStaticPages>>;
type Identity = {
  instanceId: string;
  sourceEntityId: string;
  actorAccountId: string;
  actorDisplayName: string;
  name: string;
};
type Outcome = Awaited<ReturnType<typeof mutateSvaMainserverStaticPage>>;
type ConfirmedOutcome = Extract<Outcome, { status: 'saved' | 'deleted' }>;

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

export const canUpdateFamily = async (
  ctx: RequestContext,
  family: readonly { id: string }[],
  ownership: StaticPageOwnership
) =>
  (
    await Promise.all(
      family.map(async ({ id }) => {
        const current = exactStaticPageOwnership(ownership, id);
        const read = await authorizeStaticPage(ctx, 'read', id, current);
        return read.ok ? authorizeStaticPage(ctx, 'update', id, current) : read;
      })
    )
  ).every(({ ok }) => ok);

async function canCreateVariant(ctx: RequestContext, family: Family, ownership: StaticPageOwnership) {
  if (family.length === 0 && ownership) {
    return (await authorizeStaticPage(ctx, 'update', ownership.id, ownership)).ok;
  }
  return canUpdateFamily(ctx, family, ownership);
}

export async function writeStaticPage(
  ctx: RequestContext,
  connection: Connection,
  command: Command,
  current: Entry | null,
  family: Family,
  ownership: StaticPageOwnership,
  identity: Identity
) {
  const currentOwnership = current ? exactStaticPageOwnership(ownership, current.id) : undefined;
  const access = await authorizeStaticPage(ctx, command.action, current?.id, currentOwnership);
  if (!access.ok) return new Response(null, { status: access.status });
  if (command.action === 'create' && !(await canCreateVariant(ctx, family, ownership))) {
    return new Response(null, { status: 403 });
  }
  const personalExistingContent =
    currentOwnership?.owner?.type === 'account' &&
    currentOwnership.owner.id === identity.actorAccountId
      ? ({ actingPrincipalType: 'user', existingContent: true } as const)
      : {};
  const principal = await resolveMutationPrincipalContext({
    ...connection,
    ...personalExistingContent,
    actorAccountId: identity.actorAccountId,
  });
  if (!principal.ok) return new Response(null, { status: 403 });
  const initialOwner =
    command.action === 'create' && family.length === 0 && !ownership
      ? principalOwner(principal.context)
      : undefined;
  const result = await mutateSvaMainserverStaticPage(
    {
      ...connection,
      ...personalExistingContent,
      actingPrincipalType: principal.context.actingPrincipalType,
      credentialFingerprint: principal.context.credentialFingerprint,
    },
    command
  ).catch(() => ({ status: 'unconfirmed' }) as const);
  if (result.status !== 'saved' && result.status !== 'deleted') return json(result);
  return finishWrite({
    result,
    current,
    command,
    identity,
    family,
    ownership,
    initialOwner,
  });
}

async function finishWrite({
  result,
  current,
  command,
  identity,
  family,
  ownership,
  initialOwner,
}: {
  result: ConfirmedOutcome;
  current: Entry | null;
  command: Command;
  identity: Identity;
  family: Family;
  ownership: StaticPageOwnership;
  initialOwner?: ReturnType<typeof principalOwner>;
}) {
  const mutationRef = randomUUID();
  const id = result.status === 'saved' ? result.page.id : result.id;
  const knownIds = (ownership?.variantIds ?? []).filter(
    (variantId) => !(result.status === 'deleted' && variantId === id)
  );
  const hasVerifiedFamily = family.some((item) => knownIds.includes(item.id));
  if (
    command.action === 'create' &&
    (initialOwner || (ownership?.owner && (hasVerifiedFamily || family.length === 0)))
  ) {
    knownIds.push(id);
  }
  try {
    await recordStaticPageMutation({
      ...identity,
      operation: command.action,
      variantId: id,
      variantIds: knownIds,
      version: result.status === 'saved' ? result.page.version : (current?.version ?? null),
      mutationRef,
      initialOwner,
      currentOwner: ownership?.owner,
      currentOwnerDisplayName: ownership?.ownerDisplayName,
    });
  } catch {
    logger.warn('Static page mutation metadata could not be updated', { mutationRef });
    return json({ ...result, reconciliationRequired: true });
  }
  return json(result);
}
