import { z } from 'zod';
import {
  readMainserverScopeResolverMode,
  reserveIdempotency,
  validateCsrf,
  type AuthenticatedRequestContext,
} from '@sva/auth-runtime/server';
import { finishGalleryWrite, readGalleryWriteRejection } from './gallery-media.js';
import { errorJson, isResponse, json } from './content-route-core.js';
import {
  finalizeMainserverMutation,
  resolveMainserverMutationActor,
  resolveMainserverResourceAccess,
} from './mutation-principal.js';
import { resolveMainserverResourceActorOrResponse } from './mutation-principal-actor.js';
import { filterMainserverItemsByResourceAccess } from './mutation-principal-resource-access.js';
import {
  getSvaMainserverVoucher,
  getSvaMainserverVoucherPoi,
  listSvaMainserverPoi,
  listSvaMainserverVouchers,
} from './service.js';
import { parseMainserverListQuery } from './list-pagination.js';
import {
  authorizeVoucherMedia,
  syncVoucherMedia,
  reconcileVoucherReferences,
} from './poi-route-vouchers.js';
import {
  raw,
  records,
  voucherContentFingerprint,
  voucherSnapshotHash,
  voucherWriteMatches,
  rawRecordSchema,
} from './vouchers-snapshot.js';
import { TYPE, BASE, local } from './vouchers-route-access.js';
import { voucherPoiWriteFields } from '../generated/vouchers.js';
export const reconcile = async (request: Request, ctx: AuthenticatedRequestContext) => {
  if (validateCsrf(request))
    return errorJson(403, 'csrf_validation_failed', 'csrf_validation_failed');
  const parsed = z
    .object({ preparationId: z.string().uuid(), payloadHash: z.string().regex(/^[a-f0-9]{64}$/) })
    .strict()
    .safeParse(await request.json());
  if (!parsed.success) return errorJson(400, 'voucher_invalid_input', 'voucher_invalid_input');
  const authorized = await local(ctx, 'vouchers.read');
  if (isResponse(authorized)) return authorized;
  const actor = await resolveMainserverMutationActor({
    request,
    ctx,
    authorizedActor: authorized,
    existingContent: true,
  });
  if (isResponse(actor)) return actor;
  if (actor.operationExternalId !== parsed.data.preparationId)
    return errorJson(400, 'voucher_invalid_input', 'voucher_invalid_input');
  const prepared = await reserveIdempotency({
    instanceId: actor.instanceId,
    actorAccountId: actor.actorAccountId,
    endpoint: `${BASE}:prepare`,
    idempotencyKey: parsed.data.preparationId,
    payloadHash: parsed.data.payloadHash,
  });
  if (prepared.status !== 'replay')
    return errorJson(409, 'voucher_outcome_unknown', 'voucher_outcome_unknown');
  const binding = z
    .object({
      poiId: z.string(),
      voucherIdentity: z.string(),
      recoveryContext: z.string(),
      operation: z.enum(['create', 'update']),
      siblingIdentities: z.record(z.string(), z.string()),
      previousMediaIds: z.array(z.string()).default([]),
      expectedSnapshot: rawRecordSchema.nullable().default(null),
      mediaSaveId: z.string().uuid().optional(),
      originalTargetId: z.string().optional(),
    })
    .parse(prepared.responseBody);
  if (
    binding.recoveryContext !==
    voucherSnapshotHash({
      organization: actor.activeOrganizationId ?? null,
      principal: actor.actingPrincipalType,
      credential: actor.credentialFingerprint,
    })
  )
    return errorJson(409, 'voucher_context_changed', 'voucher_context_changed');
  const rejection = await readGalleryWriteRejection(actor, TYPE);
  if (rejection) return rejection;
  const poiAccess = await local(ctx, 'poi.read', binding.poiId, 'poi.point-of-interest');
  if (isResponse(poiAccess)) return poiAccess;
  const aggregate = await getSvaMainserverVoucherPoi({ ...actor, poiId: binding.poiId });
  // The complete expectation also contains the bound POI operation identity.
  // Old preparations without an expectation remain unresolved.
  if (!voucherWriteMatches(aggregate.poi, binding.expectedSnapshot, voucherPoiWriteFields))
    return errorJson(409, 'voucher_outcome_unknown', 'voucher_outcome_unknown');
  const matches = records(aggregate.poi.vouchers).filter(
    (item) => item.payload != null && raw(item.payload).id === binding.voucherIdentity
  );
  if (matches.length !== 1)
    return errorJson(409, 'voucher_outcome_unknown', 'voucher_outcome_unknown');
  const confirmed = matches[0]!;
  const id = String(confirmed.id);
  const access = await local(ctx, 'vouchers.read', id);
  if (isResponse(access)) return access;
  const data = await getSvaMainserverVoucher({ ...actor, voucherId: id });
  const resourceAccess = await resolveMainserverResourceAccess({
    actor,
    actions: ['vouchers.read'],
    contentType: TYPE,
    item: { id, dataProvider: data.dataProvider ?? undefined },
    forceExactScopeActions: ['vouchers.read'],
  });
  if (!resourceAccess['vouchers.read']) return errorJson(403, 'forbidden', 'forbidden');
  if (data.contentFingerprint !== voucherContentFingerprint(confirmed))
    return errorJson(409, 'voucher_outcome_unknown', 'voucher_outcome_unknown');
  const changes = resolveVoucherIdentityChanges(binding.siblingIdentities, aggregate.poi.vouchers);
  const mediaAccess = await authorizeVoucherMedia(
    ctx,
    data.mediaContents,
    binding.previousMediaIds,
    data.id,
    binding.mediaSaveId
  );
  if (mediaAccess) return mediaAccess;
  await finishGalleryWrite(actor, TYPE, async (service) => {
    await reconcileVoucherReferences(actor.instanceId, changes, service);
    await syncVoucherMedia(
      actor.instanceId,
      data.id,
      data.mediaContents,
      binding.previousMediaIds,
      binding.mediaSaveId
        ? {
            operationId: binding.mediaSaveId,
            actorSubject: ctx.user.id,
            originalTargetId: binding.originalTargetId,
          }
        : undefined,
      service
    );
  });
  await finalizeMainserverMutation({
    actor,
    providerOutcome: 'succeeded',
    reconciliationStatus: 'complete',
    completedSteps: ['provider_write', 'readback', 'reconciled'],
    contentId: data.id,
    observedDataProviderId: data.dataProvider?.id,
  });
  return json({ data, meta: { affectedPoiId: binding.poiId, operation: binding.operation } });
};
function resolveVoucherIdentityChanges(
  siblingIdentities: Record<string, string>,
  vouchers: unknown
) {
  return Object.entries(siblingIdentities).map(([previousId, identity]) => {
    const match = records(vouchers).filter(
      (item) => item.payload != null && raw(item.payload).id === identity
    );
    if (match.length !== 1) throw new Error('voucher_identity_conflict');
    return { previousId, id: String(match[0]!.id) };
  });
}
export const locations = async (request: Request, ctx: AuthenticatedRequestContext) => {
  const authorized = await local(ctx, 'poi.read', undefined, 'poi.point-of-interest');
  if (isResponse(authorized)) return authorized;
  const actor = await resolveMainserverResourceActorOrResponse({
    request,
    ctx,
    authorizedActor: authorized,
  });
  if (isResponse(actor)) return actor;
  if (!actor) return errorJson(403, 'forbidden', 'forbidden');
  const page = await listSvaMainserverPoi({
    ...actor,
    ...parseMainserverListQuery(request),
    includeInvisible: true,
  });
  const editable = await filterMainserverItemsByResourceAccess({
    actor,
    actions: ['poi.read', 'poi.update'],
    contentType: 'poi.point-of-interest',
    forceExactScopeActions: ['poi.read', 'poi.update'],
    items: page.data.filter((item) => item.dataProvider?.id?.trim()),
  });
  const data = editable.map((item) => ({
    id: item.id,
    name: item.name,
    addresses: item.addresses,
  }));
  return json({ data, pagination: page.pagination });
};
export const read = async (request: Request, ctx: AuthenticatedRequestContext, id?: string) => {
  const authorized = await local(ctx, 'vouchers.read', id);
  if (isResponse(authorized)) return authorized;
  const automatic = Boolean(id) && readMainserverScopeResolverMode() === 'automatic';
  const actor = await resolveMainserverResourceActorOrResponse({
    request,
    ctx,
    authorizedActor: authorized,
    ...(id ? { existingContent: true } : {}),
  });
  if (isResponse(actor)) return actor;
  if (!actor) return errorJson(403, 'forbidden', 'forbidden');
  if (!id) {
    const url = new URL(request.url);
    const result = await listSvaMainserverVouchers({
      ...actor,
      ...parseMainserverListQuery(request),
      poiId: url.searchParams.get('poiId') ?? undefined,
      visible: url.searchParams.has('visible')
        ? url.searchParams.get('visible') === 'true'
        : undefined,
      search: url.searchParams.get('search') ?? undefined,
      categoryId: url.searchParams.get('categoryId') ?? undefined,
    });
    const data = await filterMainserverItemsByResourceAccess({
      actor,
      actions: ['vouchers.read'],
      contentType: TYPE,
      forceExactScopeActions: ['vouchers.read'],
      items: result.data,
    });
    return json({ ...result, data });
  }
  const data = await getSvaMainserverVoucher({ ...actor, voucherId: id });
  const access = await resolveMainserverResourceAccess({
    actor,
    actions: ['vouchers.read', 'vouchers.update', 'vouchers.publish'],
    contentType: TYPE,
    item: { id: data.id, dataProvider: data.dataProvider ?? undefined },
    forceExactScopeActions: ['vouchers.read'],
    ...(automatic ? { requiredAction: 'vouchers.read' } : {}),
  });
  if (!access['vouchers.read']) return errorJson(403, 'forbidden', 'forbidden');
  return json({ data, meta: { access }, fetchedAt: new Date().toISOString() });
};
