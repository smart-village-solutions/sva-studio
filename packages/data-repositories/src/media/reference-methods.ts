import { randomUUID } from 'node:crypto';
import type { SqlExecutor } from '../iam/repositories/types.js';
import type { MediaRepository } from './repository-types.js';
import { completeGalleryContentSaveOperationStatement } from './content-save-finalize-statements.js';
import type { MediaReferenceRow } from './rows.js';
import { mapReferenceRow } from './rows.js';
import {
  deleteGalleryReferencesStatement,
  deleteReferencesForTargetStatement,
  insertReferenceStatement,
  listReferencesByAssetIdStatement,
  listReferencesByTargetStatement,
  lockReferenceAssetsStatement,
} from './storage-reference-statements.js';

const lockGallery = (
  executor: SqlExecutor,
  {
    instanceId,
    targetType,
    targetId,
  }: Readonly<{ instanceId: string; targetType: string; targetId: string }>
) =>
  executor.execute({
    text: 'SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2));',
    values: [instanceId, JSON.stringify(['media.gallery', targetType, targetId])],
  });

const replaceGalleryReferences = async (
  executor: SqlExecutor,
  {
    instanceId,
    targetType,
    targetId,
    previousAssetIds,
    assetIds,
  }: Parameters<MediaRepository['replaceGalleryReferences']>[0]
): Promise<void> => {
  const desiredIds = [...new Set(assetIds.map((id) => id.toLowerCase()))];
  const previousIds = new Set(previousAssetIds.map((id) => id.toLowerCase()));
  // This content gallery owns the previous and requested selections for its target.
  const affectedIds = new Set([...previousIds, ...desiredIds]);
  if (affectedIds.size === 0) return;

  await lockGallery(executor, { instanceId, targetType, targetId });
  const { rows } = await executor.execute<MediaReferenceRow>(
    listReferencesByTargetStatement(instanceId, targetType, targetId)
  );
  const gallery = rows.filter(
    (row) => row.role === 'gallery_item' && affectedIds.has(row.asset_id)
  );
  const byAssetId = new Map(gallery.map((row) => [row.asset_id, row]));
  const sameOrder =
    gallery.length === desiredIds.length &&
    desiredIds.every((id, sortOrder) => byAssetId.get(id)?.sort_order === sortOrder);
  // A stale reference cannot exempt a provider addition from validation.
  const newAssetIds = desiredIds.filter((id) => !previousIds.has(id) || !byAssetId.has(id));
  if (sameOrder && newAssetIds.length === 0) return;

  if (desiredIds.length > 0) {
    // Lock every asset needed by the inserts in the same order as other reference writes.
    const locked = await executor.execute(
      lockReferenceAssetsStatement(instanceId, desiredIds, newAssetIds)
    );
    if (locked.rowCount !== desiredIds.length) throw new Error('media_reference_asset_unavailable');
  }

  if (sameOrder) return;

  if (gallery.length > 0) {
    await executor.execute(
      deleteGalleryReferencesStatement(
        instanceId,
        targetType,
        targetId,
        gallery.map(({ id }) => id)
      )
    );
  }
  for (const [sortOrder, assetId] of desiredIds.entries()) {
    await executor.execute(
      insertReferenceStatement(instanceId, {
        id: byAssetId.get(assetId)?.id ?? randomUUID(),
        assetId,
        targetType,
        targetId,
        role: 'gallery_item',
        sortOrder,
      })
    );
  }
};

export const createReferenceMethods = (
  executor: SqlExecutor
): Pick<
  MediaRepository,
  | 'replaceReferences'
  | 'replaceGalleryReferences'
  | 'completeGalleryContentSaveOperation'
  | 'listReferencesByAssetId'
  | 'listReferencesByTarget'
  | 'getUsageImpact'
> => ({
  async replaceReferences(input) {
    const assetIds = [...new Set(input.references.map(({ assetId }) => assetId))];
    if (assetIds.length > 0) {
      const locked = await executor.execute(
        lockReferenceAssetsStatement(input.instanceId, assetIds)
      );
      if (locked.rowCount !== assetIds.length) throw new Error('media_reference_asset_unavailable');
    }
    await executor.execute(
      deleteReferencesForTargetStatement(input.instanceId, input.targetType, input.targetId)
    );
    for (const reference of input.references) {
      await executor.execute(insertReferenceStatement(input.instanceId, reference));
    }
  },
  replaceGalleryReferences: (input) => replaceGalleryReferences(executor, input),
  async completeGalleryContentSaveOperation(input) {
    await lockGallery(executor, input);
    const { rows } = await executor.execute<{ outcome: 'unchanged' | 'committed' | 'denied' }>(
      completeGalleryContentSaveOperationStatement(input)
    );
    if (rows[0]?.outcome === 'unchanged') return;
    if (rows[0]?.outcome !== 'committed') throw new Error('media_content_save_gallery_conflict');
    await replaceGalleryReferences(executor, input);
  },
  async listReferencesByAssetId(instanceId, assetId) {
    const result = await executor.execute<MediaReferenceRow>(
      listReferencesByAssetIdStatement(instanceId, assetId)
    );
    return result.rows.map(mapReferenceRow);
  },
  async listReferencesByTarget(instanceId, targetType, targetId) {
    const result = await executor.execute<MediaReferenceRow>(
      listReferencesByTargetStatement(instanceId, targetType, targetId)
    );
    return result.rows.map(mapReferenceRow);
  },
  async getUsageImpact(instanceId, assetId) {
    const references = await this.listReferencesByAssetId(instanceId, assetId);
    return {
      assetId,
      totalReferences: references.length,
      references,
    };
  },
});
