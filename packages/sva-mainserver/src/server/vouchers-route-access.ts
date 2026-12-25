import { randomUUID } from 'node:crypto';
import { readGalleryMediaSaveId } from './gallery-media.js';
import { z } from 'zod';
import {
  authorizeContentPrimitiveForUser,
  type AuthenticatedRequestContext,
} from '@sva/auth-runtime/server';
import { errorJson, isResponse, withMutationNotApplied } from './content-route-core.js';
import {
  resolveMainserverResourceAccess,
  type MainserverMutationActor,
} from './mutation-principal.js';
import { getSvaMainserverVoucherPoi } from './service.js';
import { authorizeVoucherMedia } from './poi-route-vouchers.js';
import { voucherHasContentChanges, voucherInputSchema } from './vouchers-model.js';
import { raw, records, voucherContentFingerprint, voucherSnapshotHash } from './vouchers-snapshot.js';
export const TYPE = 'vouchers.voucher';
export const BASE = '/api/v1/mainserver/vouchers';
export const preparationSchema = z
  .object({
    voucher: voucherInputSchema,
    voucherId: z.string().regex(/^\d+$/).optional(),
    baseFingerprint: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    preparationId: z.string().uuid().optional(),
    confirmed: z.boolean().optional(),
    preparationFingerprint: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
  })
  .strict();
export const local = async (
  ctx: AuthenticatedRequestContext,
  action: string,
  contentId?: string,
  contentType = TYPE
) => {
  const decision = await authorizeContentPrimitiveForUser({
    ctx,
    action,
    resource: { contentType, ...(contentId ? { contentId } : {}) },
    // Location options enforce exact read/update scope on every returned POI.
    credentialVisibleCompatibility:
      (Boolean(contentId) && contentType === TYPE) ||
      (action === 'poi.read' && !contentId && contentType === 'poi.point-of-interest'),
  });
  return decision.ok
    ? {
        instanceId: decision.actor.instanceId,
        keycloakSubject: decision.actor.keycloakSubject,
        activeOrganizationId: decision.actor.organizationId ?? ctx.activeOrganizationId,
      }
    : errorJson(decision.status, decision.error, decision.message, decision.permissionDenial);
};
export const authorizedAggregate = async (
  ctx: AuthenticatedRequestContext,
  actor: MainserverMutationActor,
  body: z.infer<typeof preparationSchema>,
  mediaSaveId?: string
) => {
  const poiId = body.voucher.pointOfInterestIds[0];
  if (!poiId) return errorJson(400, 'voucher_invalid_input', 'voucher_invalid_input');
  const current = await getSvaMainserverVoucherPoi({ ...actor, poiId });
  if (!allowedVoucherCategories(body.voucher.categories, current.categories ?? []))
    return errorJson(400, 'voucher_invalid_input', 'voucher_invalid_input');
  const dataProvider = z
    .object({ id: z.string().trim().min(1) })
    .safeParse(current.poi.dataProvider);
  if (!dataProvider.success)
    return errorJson(403, 'voucher_ownership_conflict', 'voucher_ownership_conflict');
  const poiAccess = await resolveMainserverResourceAccess({
    actor,
    actions: ['poi.read', 'poi.update'],
    contentType: 'poi.point-of-interest',
    item: { id: poiId, dataProvider: dataProvider.data },
    forceExactScopeActions: ['poi.read', 'poi.update'],
  });
  if (!poiAccess['poi.read'] || !poiAccess['poi.update'])
    return errorJson(403, 'forbidden', 'forbidden');
  const siblings = records(current.poi.vouchers);
  if (body.voucherId && !siblings.some((item) => item.id === body.voucherId))
    return errorJson(409, 'voucher_content_conflict', 'voucher_content_conflict');
  for (const item of siblings) {
    const result = await local(ctx, 'vouchers.update', String(item.id));
    if (isResponse(result)) return result;
  }
  const target = siblings.find((item) => item.id === body.voucherId);
  if (
    target &&
    (body.baseFingerprint !== voucherContentFingerprint(target) ||
      target.visible !== body.voucher.visible)
  )
    return errorJson(409, 'voucher_content_conflict', 'voucher_content_conflict');
  if (target && !voucherHasContentChanges(target, body.voucher))
    return errorJson(409, 'voucher_no_changes', 'voucher_no_changes');
  if (target ? target.visible !== body.voucher.visible : body.voucher.visible) {
    const publish = await local(ctx, 'vouchers.publish', body.voucherId);
    if (isResponse(publish)) return publish;
  }
  const previousMediaIds = voucherMediaIds(target);
  const mediaAccess = await authorizeVoucherMedia(
    ctx,
    body.voucher.mediaContents,
    previousMediaIds,
    body.voucherId,
    mediaSaveId
  );
  if (mediaAccess) return mediaAccess;
  return { ...current, siblings, poiId, previousMediaIds };
};
export type VoucherPreparationBody = z.infer<typeof preparationSchema>;
export type VoucherAggregate = Exclude<Awaited<ReturnType<typeof authorizedAggregate>>, Response>;

function allowedVoucherCategories(
  requested: readonly { name: string }[],
  categories: readonly Record<string, unknown>[]
) {
  return requested.every((category) =>
    categories.some(
      (item) =>
        item.name === category.name &&
        item.active === true &&
        (!Array.isArray(item.dataTypes) ||
          !item.dataTypes.length ||
          item.dataTypes.includes('generic_item_voucher'))
    )
  );
}

function voucherMediaIds(target: Record<string, unknown> | undefined) {
  return target
    ? records(target.mediaContents ?? []).flatMap((item) => {
        const id = item.payload == null ? undefined : raw(item.payload).studioMediaAssetId;
        return typeof id === 'string' ? [id] : [];
      })
    : [];
}

export function resolveVoucherPreparation(
  request: Request,
  operation: string,
  actor: MainserverMutationActor,
  body: VoucherPreparationBody
) {
  const reject = (status: number, code: string) =>
    withMutationNotApplied(errorJson(status, code, code));
  if (operation === 'commit' && actor.operationExternalId !== body.preparationId)
    return reject(400, 'voucher_invalid_input');
  const mediaSaveId = readGalleryMediaSaveId(request);
  const preparationId =
    operation === 'prepare' ? (mediaSaveId ?? randomUUID()) : body.preparationId;
  if (!preparationId) return reject(400, 'voucher_confirmation_required');
  if (mediaSaveId && mediaSaveId !== preparationId) return reject(409, 'voucher_media_unavailable');
  return { preparationId, mediaSaveId };
}

export function preparedVoucherHash(
  actor: MainserverMutationActor,
  aggregate: VoucherAggregate,
  body: VoucherPreparationBody,
  operation: string,
  mediaSaveId?: string
) {
  return voucherSnapshotHash({
    fingerprint: operation === 'prepare' ? aggregate.fingerprint : body.preparationFingerprint,
    voucher: body.voucher,
    voucherId: body.voucherId ?? null,
    ...(mediaSaveId ? { mediaSaveId } : {}),
    organization: actor.activeOrganizationId ?? null,
    principal: actor.actingPrincipalType,
    credential: actor.credentialFingerprint,
  });
}
