import { randomUUID } from 'node:crypto';
import { buildVoucherWrite, VoucherPrewriteError } from './service-internals/service-vouchers.js';
import { z } from 'zod';
import {
  completeIdempotency,
  reserveIdempotency,
  validateCsrf,
  type AuthenticatedRequestContext,
} from '@sva/auth-runtime/server';
import { errorJson, isResponse, json, withMutationNotApplied } from './content-route-core.js';
import {
  authorizeMainserverCreateForPrincipal,
  authorizeMainserverExistingContent,
  finalizeMainserverMutation,
  resolveMainserverMutationActor,
  runMainserverMutationWithFailureFinalization,
  type MainserverMutationActor,
} from './mutation-principal.js';
import { writeSvaMainserverVoucher } from './service.js';
import {
  galleryWriteConflict,
  reserveGalleryWrite,
  finishGalleryWrite,
  readGalleryMediaSaveId,
  rejectGalleryWrite,
} from './gallery-media.js';
import { syncVoucherMedia, reconcileVoucherReferences } from './poi-route-vouchers.js';
import { raw, voucherSnapshotHash } from './vouchers-snapshot.js';
import {
  TYPE,
  BASE,
  preparationSchema,
  local,
  authorizedAggregate,
  type VoucherPreparationBody,
  type VoucherAggregate,
} from './vouchers-route-access.js';
async function preparedVoucherResult(
  actor: MainserverMutationActor,
  aggregate: VoucherAggregate,
  body: VoucherPreparationBody,
  scope: Pick<MainserverMutationActor, 'instanceId' | 'actorAccountId'>,
  preparationId: string,
  payloadHash: string,
  mediaSaveId?: string
) {
  const target = aggregate.siblings.find((item) => item.id === body.voucherId);
  const voucherIdentity =
    target?.payload == null ? preparationId : raw(target.payload).id || preparationId;
  const recoveryContext = voucherSnapshotHash({
    organization: actor.activeOrganizationId ?? null,
    principal: actor.actingPrincipalType,
    credential: actor.credentialFingerprint,
  });
  const siblingIdentities = z
    .record(z.string(), z.string())
    .parse(
      Object.fromEntries(
        aggregate.siblings.map((item) => [
          String(item.id),
          item.payload != null && typeof raw(item.payload).id === 'string' && raw(item.payload).id
            ? raw(item.payload).id
            : item.id === body.voucherId
              ? preparationId
              : randomUUID(),
        ])
      )
    );
  const { expected } = buildVoucherWrite(aggregate, {
    voucher: body.voucher,
    voucherId: body.voucherId,
    creationId: preparationId,
    siblingIdentities,
  });
  // These two technical values are freshly assigned by the writer. All content,
  // including opaque payload fields and the operation identity, must survive.
  const payload: Record<string, unknown> = { ...expected.payload };
  delete payload.studioUpdatedAt;
  delete payload.studioUpdateId;
  const expectedSnapshot = { ...expected, payload };
  const data = {
    preparationId,
    operation: body.voucherId ? 'update' : 'create',
    baseFingerprint: body.baseFingerprint,
    payloadHash,
    voucherIdentity,
    recoveryContext,
    siblingIdentities,
    previousMediaIds: aggregate.previousMediaIds,
    preparationFingerprint: aggregate.fingerprint,
    poiId: aggregate.poiId,
    poiName: aggregate.poi.name,
    affected: aggregate.siblings.map((item) => ({ id: item.id, title: item.title })),
    requiresReset: false,
  };
  await completeIdempotency({
    ...scope,
    endpoint: `${BASE}:prepare`,
    idempotencyKey: preparationId,
    status: 'COMPLETED',
    responseStatus: 200,
    responseBody: {
      ...data,
      expectedSnapshot,
      ...(mediaSaveId ? { mediaSaveId, originalTargetId: body.voucherId } : {}),
    },
  });
  return json({ data });
}
async function persistVoucher(
  ctx: AuthenticatedRequestContext,
  actor: MainserverMutationActor,
  aggregate: VoucherAggregate,
  body: VoucherPreparationBody,
  scope: Pick<MainserverMutationActor, 'instanceId' | 'actorAccountId'>,
  preparationId: string,
  siblingIdentities: Readonly<Record<string, string>>,
  action: string,
  mediaSaveId?: string
) {
  return runMainserverMutationWithFailureFinalization({
    actor,
    contentId: body.voucherId,
    operation: async () => {
      const provider = body.voucherId
        ? await authorizeMainserverExistingContent({
            actor,
            action,
            contentType: TYPE,
            contentId: body.voucherId,
            item: {
              id: body.voucherId,
              dataProvider: { id: String(raw(aggregate.poi.dataProvider).id) },
            },
          })
        : await authorizeMainserverCreateForPrincipal({ actor, action, contentType: TYPE });
      if (isResponse(provider)) return withMutationNotApplied(provider);
      const staged = mediaSaveId
        ? { operationId: mediaSaveId, actorSubject: ctx.user.id, media: body.voucher.mediaContents }
        : undefined;
      if (
        !(await reserveGalleryWrite(
          actor,
          { targetType: TYPE, scopeId: aggregate.poiId, targetId: body.voucherId },
          staged
        ))
      )
        return galleryWriteConflict('voucher_content_conflict');
      let savedData: Awaited<ReturnType<typeof writeSvaMainserverVoucher>> | undefined;
      try {
        const data = await writeSvaMainserverVoucher({
          ...actor,
          poiId: aggregate.poiId,
          voucherId: body.voucherId,
          voucher: body.voucher,
          creationId: preparationId,
          siblingIdentities: siblingIdentities,
          expectedFingerprint: aggregate.fingerprint,
        });
        savedData = data;
        await finishGalleryWrite(actor, TYPE, async (service) => {
          await reconcileVoucherReferences(actor.instanceId, data.voucherIdChanges ?? [], service);
          await syncVoucherMedia(
            actor.instanceId,
            data.id,
            mediaSaveId ? data.mediaContents : body.voucher.mediaContents,
            aggregate.previousMediaIds,
            staged
              ? {
                  operationId: staged.operationId,
                  actorSubject: staged.actorSubject,
                  originalTargetId: body.voucherId,
                }
              : undefined,
            service
          );
        });
        await finalizeMainserverMutation({
          actor,
          providerOutcome: 'succeeded',
          reconciliationStatus: 'complete',
          completedSteps: ['provider_write', 'readback'],
          contentId: data.id,
          observedDataProviderId: data.dataProvider?.id,
        });
        const response = {
          data,
          meta: {
            reset: false,
            affectedPoiId: aggregate.poiId,
            operation: body.voucherId ? 'update' : 'create',
          },
        };
        await completeIdempotency({
          ...scope,
          endpoint: `${BASE}:commit`,
          idempotencyKey: preparationId,
          status: 'COMPLETED',
          responseStatus: 200,
          responseBody: response,
        });
        return json(response);
      } catch (error) {
        const conflict = !savedData && error instanceof VoucherPrewriteError;
        if (conflict) await rejectGalleryWrite(actor, TYPE, staged);
        await finalizeMainserverMutation({
          actor,
          providerOutcome: savedData ? 'succeeded' : conflict ? 'failed' : 'unknown',
          reconciliationStatus: 'reconciliation_required',
          completedSteps: savedData ? ['provider_write', 'readback'] : [],
          contentId: savedData?.id ?? body.voucherId,
          lastErrorCode: conflict ? 'voucher_content_conflict' : 'voucher_outcome_unknown',
        }).catch(() => undefined);
        if (conflict) {
          return withMutationNotApplied(
            errorJson(409, 'voucher_content_conflict', 'voucher_content_conflict')
          );
        }
        return errorJson(409, 'voucher_outcome_unknown', 'voucher_outcome_unknown');
      }
    },
  });
}
export const mutate = async (
  request: Request,
  ctx: AuthenticatedRequestContext,
  operation: string
) => {
  const reject = (status: number, code: string) =>
    withMutationNotApplied(errorJson(status, code, code));
  const csrf = validateCsrf(request);
  if (csrf) return reject(403, 'csrf_validation_failed');
  const parsed = preparationSchema.safeParse(await request.json());
  if (!parsed.success) return reject(400, 'voucher_invalid_input');
  const body = parsed.data;
  const action = body.voucherId ? 'vouchers.update' : 'vouchers.create';
  const authorized = await local(ctx, action, body.voucherId);
  if (isResponse(authorized)) return withMutationNotApplied(authorized);
  const actor = await resolveMainserverMutationActor({
    request,
    ctx,
    authorizedActor: authorized,
    ...(body.voucherId ? { existingContent: true } : {}),
  });
  if (isResponse(actor)) return withMutationNotApplied(actor);
  if (operation === 'commit' && actor.operationExternalId !== body.preparationId)
    return reject(400, 'voucher_invalid_input');
  const mediaSaveId = readGalleryMediaSaveId(request);
  const preparationId =
    operation === 'prepare' ? (mediaSaveId ?? randomUUID()) : body.preparationId;
  if (!preparationId) return reject(400, 'voucher_confirmation_required');
  if (mediaSaveId && mediaSaveId !== preparationId) return reject(409, 'voucher_media_unavailable');
  const aggregate = await authorizedAggregate(ctx, actor, body, mediaSaveId);
  if (isResponse(aggregate)) return withMutationNotApplied(aggregate);
  const payloadHash = preparedVoucherHash(actor, aggregate, body, operation, mediaSaveId);
  const scope = { instanceId: actor.instanceId, actorAccountId: actor.actorAccountId };
  const prepared = await reserveIdempotency({
    ...scope,
    endpoint: `${BASE}:prepare`,
    idempotencyKey: preparationId,
    payloadHash,
  });
  if (operation === 'prepare') {
    if (prepared.status !== 'reserved') return reject(409, 'voucher_content_conflict');
    return preparedVoucherResult(
      actor,
      aggregate,
      body,
      scope,
      preparationId,
      payloadHash,
      mediaSaveId
    );
  }
  if (prepared.status !== 'replay') return reject(409, 'voucher_content_conflict');
  const preparedIdentities = z
    .object({
      siblingIdentities: z.record(z.string(), z.string()),
      previousMediaIds: z.array(z.string()).default([]),
    })
    .parse(prepared.responseBody);
  const attempt = await reserveIdempotency({
    ...scope,
    endpoint: `${BASE}:commit`,
    idempotencyKey: preparationId,
    payloadHash,
  });
  if (attempt.status === 'replay') return json(attempt.responseBody, attempt.responseStatus);
  if (attempt.status !== 'reserved')
    return errorJson(409, 'voucher_outcome_unknown', 'voucher_outcome_unknown');
  if (body.preparationFingerprint !== aggregate.fingerprint)
    return reject(409, 'voucher_content_conflict');
  return persistVoucher(
    ctx,
    actor,
    aggregate,
    body,
    scope,
    preparationId,
    preparedIdentities.siblingIdentities,
    action,
    mediaSaveId
  );
};

function preparedVoucherHash(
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
