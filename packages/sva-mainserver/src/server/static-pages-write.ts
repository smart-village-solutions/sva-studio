import { randomUUID } from 'node:crypto';
import type { AuthenticatedRequestContext } from '@sva/auth-runtime/server';
import {
  beginMainserverMutationJournal,
  finalizeMainserverMutationJournal,
  loadStaticPageOwnership,
  recordStaticPageMutation,
  resolveMutationPrincipalContext,
  staticPagesContentType,
  transferStaticPageOwnership,
} from '@sva/auth-runtime/server';
import { createSdkLogger } from '@sva/server-runtime';
import type { z } from 'zod';
import type { staticPageCommandSchema } from './service-internals/service-static-pages.js';
import {
  type getSvaMainserverStaticPage,
  type listSvaMainserverStaticPages,
  mutateSvaMainserverStaticPage,
} from './service.js';
import { authorizeStaticPage } from './static-pages-state.js';

const logger = createSdkLogger({ component: 'static-pages' });
const json = (data: unknown) =>
  Response.json({ data }, { headers: { 'Cache-Control': 'no-store' } });
type RequestContext = AuthenticatedRequestContext;
type Connection = Parameters<typeof listSvaMainserverStaticPages>[0];
type Entry = NonNullable<Awaited<ReturnType<typeof getSvaMainserverStaticPage>>>;
type Ownership = Awaited<ReturnType<typeof loadStaticPageOwnership>>;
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

export const exactOwnership = (ownership: Ownership, id: string) =>
  ownership?.variantIds.includes(id) ? ownership : undefined;

export const canUpdateFamily = async (
  ctx: RequestContext,
  family: readonly { id: string }[],
  ownership: Ownership
) =>
  (
    await Promise.all(
      family.map(({ id }) => authorizeStaticPage(ctx, 'update', id, exactOwnership(ownership, id)))
    )
  ).every(({ ok }) => ok);

export async function writeStaticPage(
  ctx: RequestContext,
  connection: Connection,
  command: Command,
  current: Entry | null,
  family: Family,
  ownership: Ownership,
  identity: Identity
) {
  const access = await authorizeStaticPage(
    ctx,
    command.action,
    current?.id,
    current ? exactOwnership(ownership, current.id) : undefined
  );
  if (!access.ok) return new Response(null, { status: access.status });
  if (command.action === 'create' && !(await canUpdateFamily(ctx, family, ownership))) {
    return new Response(null, { status: 403 });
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
    await recordUnconfirmedOutcome(journal, result.status);
    return json(result);
  }
  return finishWrite({
    result,
    current,
    command,
    identity,
    family,
    ownership,
    initialOwner,
    operationExternalId,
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
  operationExternalId,
}: {
  result: ConfirmedOutcome;
  current: Entry | null;
  command: Command;
  identity: Identity;
  family: Family;
  ownership: Ownership;
  initialOwner?: ReturnType<typeof principalOwner>;
  operationExternalId: string;
}) {
  const journal = { instanceId: identity.instanceId, operationExternalId };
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

async function recordUnconfirmedOutcome(
  journal: { instanceId: string; operationExternalId: string },
  status: Exclude<Outcome['status'], 'saved' | 'deleted'>
) {
  const unknown = status === 'unconfirmed';
  try {
    await finalizeMainserverMutationJournal({
      ...journal,
      providerOutcome: unknown ? 'unknown' : 'failed',
      reconciliationStatus: unknown ? 'reconciliation_required' : 'failed',
      completedSteps: [],
      lastErrorCode: status,
    });
  } catch {
    logger.warn('Static page mutation outcome could not be journaled', {
      operationExternalId: journal.operationExternalId,
    });
  }
}

async function requireJournalUpdate(
  input: Parameters<typeof finalizeMainserverMutationJournal>[0]
) {
  if (!(await finalizeMainserverMutationJournal(input)))
    throw new Error('static_page_journal_missing');
}
