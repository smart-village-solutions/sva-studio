import { randomUUID } from 'node:crypto';
import type { SqlExecutor } from '../iam/repositories/types.js';
import type { MediaRepository } from './repository-types.js';
import type { MediaReferenceRow } from './rows.js';
import { mapReferenceRow } from './rows.js';
import {
  deleteGalleryReferencesStatement,
  deleteReferencesForTargetStatement,
  insertReferenceStatement,
  listReferencesByAssetIdStatement,
  listReferencesByTargetStatement,
  lockGalleryTargetStatement,
  lockReferenceAssetsStatement,
} from './storage-reference-statements.js';

export const createReferenceMethods = (
  executor: SqlExecutor
): Pick<
  MediaRepository,
  | 'replaceReferences'
  | 'replaceGalleryReferences'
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
  async replaceGalleryReferences({ instanceId, targetType, targetId, previousAssetIds, assetIds }) {
    const desiredIds = [...new Set(assetIds)];
    // This content gallery owns the previous and requested selections for its target.
    const affectedIds = new Set([...previousAssetIds, ...desiredIds]);
    if (affectedIds.size === 0) return;

    await executor.execute(lockGalleryTargetStatement(instanceId, targetType, targetId));
    const { rows } = await executor.execute<MediaReferenceRow>(
      listReferencesByTargetStatement(instanceId, targetType, targetId)
    );
    const gallery = rows.filter(
      (row) => row.role === 'gallery_item' && affectedIds.has(row.asset_id)
    );
    const byAssetId = new Map(gallery.map((row) => [row.asset_id, row]));
    if (
      gallery.length === desiredIds.length &&
      desiredIds.every((id, sortOrder) => byAssetId.get(id)?.sort_order === sortOrder)
    )
      return;

    const newAssetIds = desiredIds.filter((id) => !byAssetId.has(id));
    if (newAssetIds.length > 0) {
      const locked = await executor.execute(
        lockReferenceAssetsStatement(instanceId, newAssetIds, true)
      );
      if (locked.rowCount !== newAssetIds.length)
        throw new Error('media_reference_asset_unavailable');
    }

    await executor.execute(
      deleteGalleryReferencesStatement(instanceId, targetType, targetId, [...affectedIds])
    );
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
