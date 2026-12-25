import { createHash } from 'node:crypto';
import { z } from 'zod';
import {
  completeIdempotency,
  reserveIdempotency,
  validateCsrf,
  withExternalContentMutationLock,
  type AuthenticatedRequestContext,
} from '@sva/auth-runtime/server';
import { jobInputSchema, JOBS_TYPE, type JobInput } from './jobs-contract.js';
import {
  galleryWriteConflict,
  reserveGalleryWrite,
  readGalleryMediaSaveId,
  rejectGalleryWrite,
} from './gallery-media.js';
import { errorJson, isResponse, withMutationNotApplied } from './content-route-core.js';
import { jobLocalAccess, authorizeJobMedia } from './jobs-route-access.js';
import { jobFingerprint } from './jobs-snapshot.js';
import { raw, voucherSnapshotHash } from './vouchers-snapshot.js';
import {
  getSvaMainserverJob,
  prepareSvaMainserverJob,
  writeSvaMainserverJob,
  loadSvaMainserverDataProviderIdentity,
} from './service.js';
import { JobPrewriteError, JobWriteError } from './service-internals/service-jobs.js';
import {
  finalizeMainserverMutation,
  resolveMainserverMutationActor,
  type MainserverMutationActor,
} from './mutation-principal.js';
import {
  endpoint,
  authorizeWrite,
  finish,
  recover,
  type Scope,
  type PreparedWrite,
} from './jobs-route-recovery.js';
const hex = z.string().regex(/^[a-f0-9]{64}$/);
const writeSchema = z.object({ job: jobInputSchema, baseFingerprint: hex.optional() }).strict();
const recoverSchema = z.object({ recover: z.literal(true), inputHash: hex }).strict();
export const operationHash = (actor: MainserverMutationActor, inputHash: string, id?: string) =>
  voucherSnapshotHash({
    inputHash,
    id,
    organization: actor.activeOrganizationId ?? null,
    principal: actor.actingPrincipalType,
    credential: actor.credentialFingerprint,
  });
export async function mutateJob(request: Request, ctx: AuthenticatedRequestContext, id?: string) {
  try {
    if (validateCsrf(request))
      return errorJson(403, 'csrf_validation_failed', 'csrf_validation_failed');
    const authorized = await jobLocalAccess(ctx, id ? 'jobs.update' : 'jobs.create', id);
    if (isResponse(authorized)) return withMutationNotApplied(authorized);
    const actor = await resolveMainserverMutationActor({
      request,
      ctx,
      authorizedActor: authorized,
      ...(id ? { existingContent: true } : {}),
    });
    if (isResponse(actor)) return withMutationNotApplied(actor);
    const text = await request.text();
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return withMutationNotApplied(errorJson(400, 'job_invalid_input', 'job_invalid_input'));
    }
    const scope = {
      instanceId: actor.instanceId,
      actorAccountId: actor.actorAccountId,
      idempotencyKey: actor.operationExternalId,
    };
    const reconciliation = recoverSchema.safeParse(body);
    if (reconciliation.success)
      return recover(
        ctx,
        actor,
        scope,
        operationHash(actor, reconciliation.data.inputHash, id),
        id
      );
    const parsed = writeSchema.safeParse(body);
    if (!parsed.success)
      return withMutationNotApplied(errorJson(400, 'job_invalid_input', 'job_invalid_input'));
    const prepared = await prepareWrite(actor, parsed.data, id);
    if (isResponse(prepared)) return withMutationNotApplied(prepared);
    const mediaSaveId = readGalleryMediaSaveId(request);
    if (mediaSaveId && mediaSaveId !== actor.operationExternalId)
      return withMutationNotApplied(
        errorJson(409, 'job_media_unavailable', 'job_media_unavailable')
      );
    const media = await authorizeJobMedia(
      ctx,
      actor,
      parsed.data.job,
      prepared.previousMediaIds,
      id,
      mediaSaveId
    );
    if (isResponse(media)) return withMutationNotApplied(media);
    const providerAuthorization = await authorizeWrite(actor, prepared);
    if (isResponse(providerAuthorization)) return withMutationNotApplied(providerAuthorization);
    // Return without awaiting: failures after this boundary must remain uncertain.
    return executeWrite(
      ctx,
      actor,
      scope,
      operationHash(actor, createHash('sha256').update(text).digest('hex'), id),
      { ...prepared, mediaSaveId },
      parsed.data.job.mediaContents,
      id
    );
  } catch (error) {
    if (error instanceof Error && /^job_[a-z_]+$/.test(error.message)) {
      const code = error.message;
      return withMutationNotApplied(errorJson(code === 'job_not_found' ? 404 : 409, code, code));
    }
    return withMutationNotApplied(errorJson(502, 'job_prewrite_failed', 'job_prewrite_failed'));
  }
}

async function executeWrite(
  ctx: AuthenticatedRequestContext,
  actor: MainserverMutationActor,
  scope: Scope,
  hash: string,
  prepared: PreparedWrite & Readonly<{ providerId: string }>,
  media: JobInput['mediaContents'],
  id?: string
) {
  const reservation = await reserveIdempotency({
    ...scope,
    endpoint: `${endpoint}:expected`,
    payloadHash: hash,
  });
  if (reservation.status === 'replay') return recover(ctx, actor, scope, hash, id);
  if (reservation.status !== 'reserved')
    return errorJson(409, 'job_outcome_unknown', 'job_outcome_unknown');
  await completeIdempotency({
    ...scope,
    endpoint: `${endpoint}:expected`,
    status: 'COMPLETED',
    responseStatus: 200,
    responseBody: prepared,
  });
  const attempt = await reserveIdempotency({
    ...scope,
    endpoint: `${endpoint}:write`,
    payloadHash: hash,
  });
  if (attempt.status !== 'reserved') return recover(ctx, actor, scope, hash, id);
  const mediaTarget = {
    targetType: JOBS_TYPE,
    targetId: id,
    previousOperationId: prepared.galleryPredecessor,
  };
  if (
    !(await reserveGalleryWrite(
      actor,
      mediaTarget,
      prepared.mediaSaveId
        ? { operationId: prepared.mediaSaveId, actorSubject: ctx.user.id, media }
        : undefined
    ))
  )
    return galleryWriteConflict('job_content_conflict');

  try {
    const data = await withExternalContentMutationLock({
      instanceId: actor.instanceId,
      referenceId: `GenericItem:jobs-provider:${createHash('sha256').update(prepared.providerId).digest('hex')}`,
      execute: () => writeSvaMainserverJob({ ...actor, prepared }),
    });
    return await finish(ctx, actor, data, prepared);
  } catch (error) {
    const conflict = error instanceof JobPrewriteError;
    const providerId = error instanceof JobWriteError ? error.providerId : undefined;
    const code = conflict ? (error as JobPrewriteError).message : 'job_outcome_unknown';
    if (conflict)
      await rejectGalleryWrite(
        actor,
        JOBS_TYPE,
        prepared.mediaSaveId
          ? { operationId: prepared.mediaSaveId, actorSubject: ctx.user.id }
          : undefined
      );

    await finalizeMainserverMutation({
      actor,
      providerOutcome: conflict ? 'failed' : providerId ? 'succeeded' : 'unknown',
      reconciliationStatus: conflict ? 'complete' : 'reconciliation_required',
      completedSteps: providerId ? ['provider_write'] : [],
      contentId: providerId ?? id,
      lastErrorCode: code,
    }).catch(() => undefined);
    const response = errorJson(409, code, code);
    if (providerId) response.headers.set('x-sva-mainserver-entity-id', providerId);
    return conflict ? withMutationNotApplied(response) : response;
  }
}

async function prepareWrite(
  actor: MainserverMutationActor,
  input: z.infer<typeof writeSchema>,
  id?: string
) {
  const current = id ? await getSvaMainserverJob({ ...actor, jobId: id }) : undefined;
  if (current && input.baseFingerprint !== jobFingerprint(current.item))
    return errorJson(409, 'job_content_conflict', 'job_content_conflict');
  const prepared = prepareSvaMainserverJob(input.job, actor.operationExternalId, current?.item);
  const predecessor = raw(current?.item.payload ?? {}).studioJobOperation;
  return {
    ...prepared,
    galleryPredecessor: typeof predecessor === 'string' ? predecessor : undefined,
    providerId:
      prepared.providerId ?? (await loadSvaMainserverDataProviderIdentity(actor)).dataProvider.id,
  };
}
