import { isMainserverGalleryContentType } from '@sva/data-repositories';
import { withMediaService, withMediaTransaction } from './repository.js';
import type { MediaService } from './service.js';

export type MarkMediaContentSaveFromMainserverResult =
  'marked' | 'not_found' | 'target_mismatch' | 'state_conflict';

export const markMediaContentSaveFromMainserverMutation = async (input: {
  readonly instanceId: string;
  readonly actorSubject: string;
  readonly operationId: string;
  readonly targetType: string;
  readonly targetId: string;
}): Promise<MarkMediaContentSaveFromMainserverResult> =>
  withMediaService(input.instanceId, async (service) => {
    const operation = await service.getContentSaveOperation({
      instanceId: input.instanceId,
      operationId: input.operationId,
      actorSubject: input.actorSubject,
    });
    if (!operation) {
      return 'not_found';
    }
    if (operation.targetType !== input.targetType) {
      return 'target_mismatch';
    }
    if (isMainserverGalleryContentType(operation.targetType)) {
      return operation.status === 'committed' && operation.targetId === input.targetId
        ? 'marked'
        : 'state_conflict';
    }
    const marked = await service.markContentSaveOperationContentSaved({
      instanceId: input.instanceId,
      operationId: input.operationId,
      actorSubject: input.actorSubject,
      targetId: input.targetId,
    });
    return marked ? 'marked' : 'state_conflict';
  });

type GalleryWriteOwner = Readonly<{
  instanceId: string;
  operationExternalId: string;
  actorAccountId: string;
  targetType: string;
}>;

const galleryOwnerValues = (input: GalleryWriteOwner) =>
  [input.instanceId, input.operationExternalId, input.actorAccountId, input.targetType] as const;

export const reserveMainserverGalleryWrite = (
  input: GalleryWriteOwner & Readonly<{ scope: string; previousOperationId?: string }>,
  prepare: (media: MediaService) => Promise<boolean>,
  onRejected?: (media: MediaService) => Promise<unknown>
): Promise<boolean> =>
  withMediaTransaction(input.instanceId, async (client, media) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [
      input.instanceId,
      input.scope,
    ]);
    const values = [...galleryOwnerValues(input), input.scope, input.previousOperationId ?? null];
    const { rows } = await client.query<{ gallery_write_outcome: string | null }>(
      `
UPDATE iam.mainserver_mutation_journal AS candidate
SET gallery_write_scope = $5,
    gallery_write_outcome = CASE WHEN EXISTS (
    SELECT 1 FROM iam.mainserver_mutation_journal AS active
    WHERE active.instance_id = candidate.instance_id
      AND active.gallery_write_scope IS NOT NULL AND active.gallery_write_outcome IS NULL
      AND (
        active.gallery_write_scope = $5
        OR (active.content_type = $4 AND active.operation_external_id = $6)
      )
    ) THEN 'not_applied' END
WHERE candidate.instance_id = $1 AND candidate.operation_external_id = $2
  AND candidate.actor_account_id = $3::uuid AND candidate.content_type = $4
  AND candidate.gallery_write_scope IS NULL
RETURNING gallery_write_outcome
`,
      values
    );
    if (!rows[0]) return false;
    if (rows[0].gallery_write_outcome === 'not_applied') {
      await onRejected?.(media);
      return false;
    }
    if (await prepare(media)) return true;
    await onRejected?.(media);
    // No upstream call has been made and the staged media claim was denied.
    await client.query(
      `UPDATE iam.mainserver_mutation_journal SET gallery_write_outcome = 'not_applied'
       WHERE instance_id = $1 AND operation_external_id = $2`,
      values.slice(0, 2)
    );
    return false;
  });

export const withMainserverGalleryScope = <T>(
  input: Readonly<{ instanceId: string; scope: string }>,
  execute: () => Promise<T>
): Promise<T | undefined> =>
  withMediaTransaction(input.instanceId, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [
      input.instanceId,
      input.scope,
    ]);
    const { rowCount } = await client.query(
      `SELECT 1 FROM iam.mainserver_mutation_journal
       WHERE instance_id = $1 AND gallery_write_scope = $2 AND gallery_write_outcome IS NULL`,
      [input.instanceId, input.scope]
    );
    if (rowCount) return undefined;
    return execute();
  });

export const wasMainserverGalleryWriteRejected = (input: GalleryWriteOwner): Promise<boolean> =>
  withMediaTransaction(input.instanceId, async (client) => {
    const { rowCount } = await client.query(
      `SELECT 1 FROM iam.mainserver_mutation_journal
       WHERE instance_id = $1 AND operation_external_id = $2
         AND actor_account_id = $3::uuid AND content_type = $4
         AND gallery_write_outcome = 'not_applied'`,
      galleryOwnerValues(input)
    );
    return rowCount === 1;
  });

export const settleMainserverGalleryWrite = (
  input: GalleryWriteOwner,
  outcome: 'applied' | 'not_applied',
  settleMedia: (media: MediaService) => Promise<void>
): Promise<boolean> =>
  withMediaTransaction(input.instanceId, async (client, media) => {
    const values = [...galleryOwnerValues(input)];
    const { rows } = await client.query<{ gallery_write_outcome: string | null }>(
      `
SELECT gallery_write_outcome FROM iam.mainserver_mutation_journal
WHERE instance_id = $1 AND operation_external_id = $2
  AND actor_account_id = $3::uuid AND content_type = $4
  AND gallery_write_scope IS NOT NULL
FOR UPDATE
`,
      values
    );
    const reservation = rows[0];
    if (!reservation) return false;
    if (reservation.gallery_write_outcome) return reservation.gallery_write_outcome === outcome;
    await settleMedia(media);
    await client.query(
      `UPDATE iam.mainserver_mutation_journal SET gallery_write_outcome = $5
       WHERE instance_id = $1 AND operation_external_id = $2
         AND actor_account_id = $3::uuid AND content_type = $4`,
      [...values, outcome]
    );
    return true;
  });
