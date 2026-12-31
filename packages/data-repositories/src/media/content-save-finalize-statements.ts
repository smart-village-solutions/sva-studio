import { compareUtf16CodeUnits } from '@sva/core';
import type { SqlStatement } from '../iam/repositories/types.js';
import { mainserverGalleryContentTypes } from './model-types.js';
import type { MediaRepository } from './repository-types.js';

export const markContentSaveOperationAbandonPendingStatement = (input: {
  readonly instanceId: string;
  readonly operationId: string;
  readonly actorSubject: string;
  readonly errorCode?: string;
}): SqlStatement => ({
  text: `
UPDATE iam.media_content_save_operations
SET status = 'abandon_pending',
    error_code = $4,
    updated_at = NOW()
WHERE id = $1::uuid
  AND instance_id = $2
  AND actor_subject = $3
  AND status IN ('preparing', 'uploading', 'saving_content', 'abandon_pending')
  AND (target_type <> ALL($5::text[]) OR editorial_write_claimed_at IS NULL)
RETURNING id;
`,
  values: [
    input.operationId,
    input.instanceId,
    input.actorSubject,
    input.errorCode ?? null,
    mainserverGalleryContentTypes,
  ],
});

export const claimContentSaveOperationRecoveryStatement = (input: {
  readonly instanceId: string;
  readonly operationId: string;
  readonly leaseOwner: string;
  readonly leaseExpiresAt: string;
  readonly now: string;
}): SqlStatement => ({
  text: `
WITH reconciled AS (
  UPDATE iam.media_content_save_operations
  SET status = 'reconciliation_required',
      error_code = COALESCE(error_code, 'content_save_interrupted'),
      lease_owner = NULL,
      lease_expires_at = NULL,
      updated_at = NOW()
  WHERE id = $1::uuid
    AND instance_id = $2
    AND status = 'saving_content'
    AND expires_at <= $5::timestamptz
  RETURNING id
), claimed AS (
  UPDATE iam.media_content_save_operations
  SET status = 'abandon_pending',
      error_code = COALESCE(error_code, 'content_save_expired'),
      lease_owner = $3,
      lease_expires_at = $4::timestamptz,
      updated_at = NOW()
  WHERE id = $1::uuid
    AND instance_id = $2
    AND status IN ('preparing', 'uploading', 'abandon_pending')
    AND expires_at <= $5::timestamptz
    AND (
      lease_owner = $3
      OR lease_expires_at IS NULL
      OR lease_expires_at <= $5::timestamptz
    )
    AND NOT EXISTS (SELECT 1 FROM reconciled)
  RETURNING
    id,
    instance_id,
    actor_subject,
    target_type,
    target_id,
    status,
    error_code,
    expires_at,
    created_at,
    updated_at
)
SELECT * FROM claimed;
`,
  values: [input.operationId, input.instanceId, input.leaseOwner, input.leaseExpiresAt, input.now],
});

export const finalizeContentSaveOperationCleanupStatement = (input: {
  readonly instanceId: string;
  readonly operationId: string;
  readonly actorSubject: string;
}): SqlStatement => ({
  text: `
WITH eligible_operation AS (
  SELECT id, instance_id
  FROM iam.media_content_save_operations
  WHERE id = $1::uuid
    AND instance_id = $2
    AND actor_subject = $3
    AND status IN ('abandon_pending', 'abandoned')
  FOR UPDATE
), deleted_operation_references AS (
  DELETE FROM iam.media_content_save_operation_references
  WHERE operation_id IN (SELECT id FROM eligible_operation)
  RETURNING id
), deleted_assets AS (
  DELETE FROM iam.media_assets AS asset
  USING eligible_operation
  WHERE asset.instance_id = eligible_operation.instance_id
    AND asset.provisional_operation_id = eligible_operation.id
    AND asset.lifecycle_status = 'provisional'
  RETURNING
    asset.id,
    asset.upload_status,
    asset.processing_status,
    asset.byte_size,
    CASE
      WHEN COALESCE(asset.technical->>'variantBytes', '') ~ '^[0-9]+$'
        THEN (asset.technical->>'variantBytes')::bigint
      ELSE 0
    END AS variant_bytes,
    CASE WHEN COALESCE(asset.technical->>'editingSourceBytes', '') ~ '^[0-9]+$'
      THEN (asset.technical->>'editingSourceBytes')::bigint ELSE 0 END AS editing_source_bytes,
    CASE WHEN COALESCE(asset.technical->>'editingDocumentBytes', '') ~ '^[0-9]+$'
      THEN (asset.technical->>'editingDocumentBytes')::bigint ELSE 0 END AS editing_document_bytes
), deleted_totals AS (
  SELECT
    COUNT(*)::integer AS asset_count,
    COALESCE(SUM(byte_size + variant_bytes + editing_source_bytes + editing_document_bytes), 0)::bigint AS total_bytes
  FROM deleted_assets
  -- Only successful finalization books usage, atomically with these statuses.
  WHERE upload_status = 'processed'
    AND processing_status = 'ready'
), usage_updated AS (
  UPDATE iam.media_storage_usage AS usage
  SET total_bytes = GREATEST(0, usage.total_bytes - deleted_totals.total_bytes),
      asset_count = GREATEST(0, usage.asset_count - deleted_totals.asset_count),
      updated_at = NOW()
  FROM deleted_totals
  WHERE usage.instance_id = $2
    AND deleted_totals.asset_count > 0
  RETURNING usage.instance_id
), finalized AS (
  UPDATE iam.media_content_save_operations AS operation
  SET status = 'abandoned',
      lease_owner = NULL,
      lease_expires_at = NULL,
      updated_at = NOW()
  WHERE operation.id IN (SELECT id FROM eligible_operation)
    AND NOT EXISTS (
      SELECT 1
      FROM iam.media_assets AS asset
      WHERE asset.provisional_operation_id = operation.id
        -- Sibling CTE writes are visible here through RETURNING, not the table snapshot.
        AND asset.id NOT IN (SELECT id FROM deleted_assets)
    )
    AND (SELECT COUNT(*) FROM deleted_operation_references) >= 0
    AND (SELECT COUNT(*) FROM usage_updated) >= 0
  RETURNING operation.id
)
SELECT EXISTS(SELECT 1 FROM finalized) AS successful;
`,
  values: [input.operationId, input.instanceId, input.actorSubject],
});

const completeGalleryContentSaveOperationSql = `
WITH operation AS (
  SELECT id, target_id, status
  FROM iam.media_content_save_operations
  WHERE id = $1::uuid
    AND instance_id = $2
    AND actor_subject = $3
    AND target_type = $4
    AND editorial_write_claimed_at IS NOT NULL
  FOR UPDATE
), eligible AS (
  SELECT id FROM operation
  WHERE status IN ('saving_content', 'outcome_unknown', 'reconciliation_required')
    AND target_id IS NOT DISTINCT FROM $5::text
    AND EXISTS (
      SELECT 1 FROM iam.media_assets AS asset
      WHERE asset.instance_id = $2
        AND asset.provisional_operation_id = operation.id
    )
    AND NOT EXISTS (
      SELECT 1 FROM iam.media_assets AS asset
      WHERE asset.instance_id = $2
        AND asset.provisional_operation_id = operation.id
        AND (
          asset.provisional_owner_subject IS DISTINCT FROM $3::text
          OR asset.lifecycle_status <> 'provisional'
          OR asset.visibility <> 'public'
          OR asset.upload_status <> 'processed'
          OR asset.processing_status <> 'ready'
          OR asset.deletion_pending
          OR NOT (asset.id = ANY($7::uuid[]))
          OR NOT EXISTS (
            SELECT 1 FROM iam.media_content_save_operation_references AS reference
            WHERE reference.instance_id = $2
              AND reference.operation_id = operation.id
              AND reference.asset_id = asset.id
              AND reference.role = 'gallery_item'
          )
        )
    )
), activated AS (
  UPDATE iam.media_assets AS asset
  SET lifecycle_status = 'active',
      provisional_operation_id = NULL,
      provisional_owner_subject = NULL,
      provisional_draft_id = NULL,
      provisional_expires_at = NULL,
      updated_at = NOW()
  FROM eligible
  WHERE asset.instance_id = $2
    AND asset.provisional_operation_id = eligible.id
  RETURNING asset.id
), committed AS (
  UPDATE iam.media_content_save_operations AS saved
  SET target_id = $6,
      status = 'committed',
      error_code = NULL,
      updated_at = NOW()
  WHERE saved.id IN (SELECT id FROM eligible)
    AND EXISTS (SELECT 1 FROM activated)
  RETURNING saved.id, saved.instance_id
), released AS (
  DELETE FROM iam.media_content_save_operation_references AS reference
  USING committed
  WHERE reference.operation_id = committed.id
    AND reference.instance_id = committed.instance_id
)
SELECT CASE
  WHEN EXISTS (SELECT 1 FROM operation WHERE status = 'committed' AND target_id = $6::text)
    THEN 'unchanged'
  WHEN EXISTS (SELECT 1 FROM committed) THEN 'committed'
  ELSE 'denied'
END AS outcome;
`;

export const completeGalleryContentSaveOperationStatement = (
  input: Parameters<MediaRepository['completeGalleryContentSaveOperation']>[0]
): SqlStatement => ({
  text: completeGalleryContentSaveOperationSql,
  values: [
    input.operationId,
    input.instanceId,
    input.actorSubject,
    input.targetType,
    input.originalTargetId ?? null,
    input.targetId,
    [...new Set(input.assetIds)].sort(compareUtf16CodeUnits),
  ],
});
