import type { MainserverProjectionRowInput } from './iam-content-list-projection-model.server.js';

export const scopedSyncStateSelectSql = `
SELECT
  sync_scope_key,
  last_started_at::text,
  last_succeeded_at::text,
  last_failed_at::text,
  last_error_code,
  last_error_message,
  projected_count,
  snapshot_state,
  refresh_run_id::text,
  refresh_phase,
  completed_page,
  available_count,
  is_total_final,
  skipped_invalid_count,
  snapshot_invalidated
FROM iam.content_list_projection_sync_state
WHERE instance_id = $1
  AND source_system = 'mainserver'
  AND content_type = $2
  AND sync_scope_key = $3
LIMIT 1;`;

export const legacySyncStateSelectSql = `
SELECT
  content_type AS sync_scope_key,
  last_started_at::text,
  last_succeeded_at::text,
  last_failed_at::text,
  last_error_code,
  last_error_message,
  projected_count,
  snapshot_state,
  refresh_run_id::text,
  refresh_phase,
  completed_page,
  available_count,
  is_total_final,
  skipped_invalid_count,
  snapshot_invalidated
FROM iam.content_list_projection_sync_state
WHERE instance_id = $1
  AND source_system = 'mainserver'
  AND content_type = $2
LIMIT 1;`;

export const reserveProjectionGenerationSql = `INSERT INTO iam.content_list_projection_sync_state (
  instance_id, source_system, content_type, sync_scope_key, generation
) VALUES ($1, 'mainserver', $2, $3, 1)
ON CONFLICT (instance_id, source_system, content_type, sync_scope_key)
DO UPDATE SET generation = iam.content_list_projection_sync_state.generation + 1
RETURNING generation::text;`;

export const scopedSnapshotInvalidationSql = `UPDATE iam.content_list_projection_sync_state
SET snapshot_invalidated = TRUE, updated_at = NOW()
WHERE instance_id = $1 AND source_system = 'mainserver' AND content_type = $2
  AND sync_scope_key <> $3 AND sync_scope_key <> $4;`;

export const legacySnapshotInvalidationSql = `UPDATE iam.content_list_projection_sync_state
SET snapshot_invalidated = TRUE, updated_at = NOW()
WHERE instance_id = $1 AND source_system = 'mainserver' AND content_type = $2;`;

const toNullableProjectionValue = <T>(value: T | null | undefined): T | null => value ?? null;

const toRequiredProjectionReference = (value: string | null | undefined): string => value ?? '';

const mapMainserverProjectionPayloadRow = (
  row: MainserverProjectionRowInput,
  _actorAccountId: string | undefined,
  projectionScopeKey: string
) => ({
  id: row.id,
  instance_id: row.instanceId,
  projection_scope_key: projectionScopeKey,
  organization_id: toNullableProjectionValue(row.organizationId),
  owner_user_id: toNullableProjectionValue(row.ownerUserId),
  owner_organization_id: toNullableProjectionValue(row.ownerOrganizationId),
  content_type: row.contentType,
  title: row.title,
  published_at: toNullableProjectionValue(row.publishedAt),
  publish_from: toNullableProjectionValue(row.publishFrom),
  publish_until: toNullableProjectionValue(row.publishUntil),
  created_at: row.createdAt,
  created_by: row.createdBy,
  updated_at: row.updatedAt,
  updated_by: row.updatedBy,
  author_display_mode: row.authorDisplayMode,
  author_display_name: row.author,
  source_data_provider_id: toNullableProjectionValue(row.sourceDataProviderId),
  source_data_provider_name: toNullableProjectionValue(row.sourceDataProviderName),
  credential_source: toNullableProjectionValue(row.credentialSource),
  credential_fingerprint: toNullableProjectionValue(row.credentialFingerprint),
  authorization_mode: row.authorizationMode ?? 'credential_visible_compatibility',
  payload_json: row.payload,
  status: row.status,
  validation_state: row.validationState,
  history_ref: row.historyRef,
  current_revision_ref: toRequiredProjectionReference(row.currentRevisionRef),
  last_audit_event_ref: toRequiredProjectionReference(row.lastAuditEventRef),
  source_entity_type: row.sourceEntityType,
  source_entity_id: row.sourceEntityId,
});

export const buildMainserverProjectionPayloadJson = (
  rows: readonly MainserverProjectionRowInput[],
  actorAccountId: string | undefined,
  projectionScopeKey: string
): string =>
  JSON.stringify(
    rows.map((row) => mapMainserverProjectionPayloadRow(row, actorAccountId, projectionScopeKey))
  );

export const scopedMainserverProjectionUpsertSql = `
INSERT INTO iam.content_list_projection (
  id,
  instance_id,
  projection_scope_key,
  organization_id,
  owner_user_id,
  owner_organization_id,
  content_type,
  title,
  published_at,
  publish_from,
  publish_until,
  created_at,
  created_by,
  updated_at,
  updated_by,
  author_display_mode,
  author_display_name,
  source_data_provider_id,
  source_data_provider_name,
  credential_source,
  credential_fingerprint,
  authorization_mode,
  payload_json,
  status,
  validation_state,
  history_ref,
  current_revision_ref,
  last_audit_event_ref,
  source_system,
  source_entity_type,
  source_entity_id,
  projection_updated_at
)
SELECT
  item.id,
  item.instance_id,
  item.projection_scope_key,
  item.organization_id::uuid,
  item.owner_user_id::uuid,
  item.owner_organization_id::uuid,
  item.content_type,
  item.title,
  item.published_at::timestamptz,
  item.publish_from::timestamptz,
  item.publish_until::timestamptz,
  item.created_at::timestamptz,
  item.created_by,
  item.updated_at::timestamptz,
  item.updated_by,
  item.author_display_mode,
  item.author_display_name,
  item.source_data_provider_id,
  item.source_data_provider_name,
  item.credential_source,
  item.credential_fingerprint,
  item.authorization_mode,
  item.payload_json::jsonb,
  item.status,
  item.validation_state,
  item.history_ref,
  NULLIF(item.current_revision_ref, ''),
  NULLIF(item.last_audit_event_ref, ''),
  'mainserver',
  item.source_entity_type,
  item.source_entity_id,
  NOW()
FROM jsonb_to_recordset($1::jsonb) AS item(
  id text,
  instance_id text,
  projection_scope_key text,
  organization_id text,
  owner_user_id text,
  owner_organization_id text,
  content_type text,
  title text,
  published_at text,
  publish_from text,
  publish_until text,
  created_at text,
  created_by text,
  updated_at text,
  updated_by text,
  author_display_mode text,
  author_display_name text,
  source_data_provider_id text,
  source_data_provider_name text,
  credential_source text,
  credential_fingerprint text,
  authorization_mode text,
  payload_json jsonb,
  status text,
  validation_state text,
  history_ref text,
  current_revision_ref text,
  last_audit_event_ref text,
  source_entity_type text,
  source_entity_id text
)
ON CONFLICT ON CONSTRAINT content_list_projection_scope_key
DO UPDATE SET
  id = EXCLUDED.id,
  owner_user_id = EXCLUDED.owner_user_id,
  owner_organization_id = EXCLUDED.owner_organization_id,
  title = EXCLUDED.title,
  published_at = EXCLUDED.published_at,
  publish_from = EXCLUDED.publish_from,
  publish_until = EXCLUDED.publish_until,
  created_at = EXCLUDED.created_at,
  created_by = EXCLUDED.created_by,
  updated_at = EXCLUDED.updated_at,
  updated_by = EXCLUDED.updated_by,
  author_display_mode = EXCLUDED.author_display_mode,
  author_display_name = EXCLUDED.author_display_name,
  source_data_provider_id = EXCLUDED.source_data_provider_id,
  source_data_provider_name = EXCLUDED.source_data_provider_name,
  credential_source = EXCLUDED.credential_source,
  credential_fingerprint = EXCLUDED.credential_fingerprint,
  authorization_mode = EXCLUDED.authorization_mode,
  payload_json = EXCLUDED.payload_json,
  status = EXCLUDED.status,
  validation_state = EXCLUDED.validation_state,
  history_ref = EXCLUDED.history_ref,
  current_revision_ref = EXCLUDED.current_revision_ref,
  last_audit_event_ref = EXCLUDED.last_audit_event_ref,
  projection_updated_at = NOW();
`;

export const legacyMainserverProjectionUpsertSql = `
INSERT INTO iam.content_list_projection (
  id,
  instance_id,
  organization_id,
  owner_user_id,
  owner_organization_id,
  content_type,
  title,
  published_at,
  publish_from,
  publish_until,
  created_at,
  created_by,
  updated_at,
  updated_by,
  author_display_mode,
  author_display_name,
  source_data_provider_id,
  source_data_provider_name,
  credential_source,
  credential_fingerprint,
  authorization_mode,
  payload_json,
  status,
  validation_state,
  history_ref,
  current_revision_ref,
  last_audit_event_ref,
  source_system,
  source_entity_type,
  source_entity_id,
  projection_updated_at
)
SELECT
  item.id,
  item.instance_id,
  item.organization_id::uuid,
  item.owner_user_id::uuid,
  item.owner_organization_id::uuid,
  item.content_type,
  item.title,
  item.published_at::timestamptz,
  item.publish_from::timestamptz,
  item.publish_until::timestamptz,
  item.created_at::timestamptz,
  item.created_by,
  item.updated_at::timestamptz,
  item.updated_by,
  item.author_display_mode,
  item.author_display_name,
  item.source_data_provider_id,
  item.source_data_provider_name,
  item.credential_source,
  item.credential_fingerprint,
  item.authorization_mode,
  item.payload_json::jsonb,
  item.status,
  item.validation_state,
  item.history_ref,
  NULLIF(item.current_revision_ref, ''),
  NULLIF(item.last_audit_event_ref, ''),
  'mainserver',
  item.source_entity_type,
  item.source_entity_id,
  NOW()
FROM jsonb_to_recordset($1::jsonb) AS item(
  id text,
  instance_id text,
  organization_id text,
  owner_user_id text,
  owner_organization_id text,
  content_type text,
  title text,
  published_at text,
  publish_from text,
  publish_until text,
  created_at text,
  created_by text,
  updated_at text,
  updated_by text,
  author_display_mode text,
  author_display_name text,
  source_data_provider_id text,
  source_data_provider_name text,
  credential_source text,
  credential_fingerprint text,
  authorization_mode text,
  payload_json jsonb,
  status text,
  validation_state text,
  history_ref text,
  current_revision_ref text,
  last_audit_event_ref text,
  source_entity_type text,
  source_entity_id text
)
ON CONFLICT ON CONSTRAINT content_list_projection_scope_key
DO UPDATE SET
  id = EXCLUDED.id,
  owner_user_id = EXCLUDED.owner_user_id,
  owner_organization_id = EXCLUDED.owner_organization_id,
  title = EXCLUDED.title,
  published_at = EXCLUDED.published_at,
  publish_from = EXCLUDED.publish_from,
  publish_until = EXCLUDED.publish_until,
  created_at = EXCLUDED.created_at,
  created_by = EXCLUDED.created_by,
  updated_at = EXCLUDED.updated_at,
  updated_by = EXCLUDED.updated_by,
  author_display_mode = EXCLUDED.author_display_mode,
  author_display_name = EXCLUDED.author_display_name,
  source_data_provider_id = EXCLUDED.source_data_provider_id,
  source_data_provider_name = EXCLUDED.source_data_provider_name,
  credential_source = EXCLUDED.credential_source,
  credential_fingerprint = EXCLUDED.credential_fingerprint,
  authorization_mode = EXCLUDED.authorization_mode,
  payload_json = EXCLUDED.payload_json,
  status = EXCLUDED.status,
  validation_state = EXCLUDED.validation_state,
  history_ref = EXCLUDED.history_ref,
  current_revision_ref = EXCLUDED.current_revision_ref,
  last_audit_event_ref = EXCLUDED.last_audit_event_ref,
  projection_updated_at = NOW();
`;

export const reconcileProjectionOwnerCopiesSql = `
UPDATE iam.content_list_projection AS projection
SET owner_user_id = item.owner_user_id,
    owner_organization_id = item.owner_organization_id,
    source_data_provider_id = item.source_data_provider_id,
    source_data_provider_name = item.source_data_provider_name,
    authorization_mode = item.authorization_mode
FROM jsonb_to_recordset($4::jsonb) AS item(
  source_entity_type text, source_entity_id text, owner_user_id uuid, owner_organization_id uuid,
  source_data_provider_id text, source_data_provider_name text, authorization_mode text,
  credential_source text, credential_fingerprint text
)
WHERE projection.instance_id = $1 AND projection.content_type = $2
  AND projection.source_system = 'mainserver'
  AND projection.projection_scope_key = ANY($3::text[])
  AND projection.source_entity_type = item.source_entity_type
  AND projection.source_entity_id = item.source_entity_id
  AND projection.credential_source = item.credential_source
  AND projection.credential_fingerprint = item.credential_fingerprint
  AND item.authorization_mode = 'exact'
  AND (projection.owner_user_id, projection.owner_organization_id,
       projection.source_data_provider_id, projection.source_data_provider_name,
       projection.authorization_mode)
      IS DISTINCT FROM
      (item.owner_user_id, item.owner_organization_id,
       item.source_data_provider_id, item.source_data_provider_name,
       item.authorization_mode);`;

const projectionSyncFailedSql = (errorParameter: number, messageParameter: number): string => `
UPDATE iam.content_list_projection_sync_state
SET last_failed_at = NOW(), last_error_code = $${errorParameter},
 last_error_message = CASE WHEN last_error_message LIKE '{"credentialRecovery":%' THEN last_error_message ELSE $${messageParameter} END,
 snapshot_state = CASE WHEN iam.content_list_projection_sync_state.last_succeeded_at IS NULL THEN 'partial_failed' ELSE 'complete_failed' END,
 is_total_final = FALSE, updated_at = NOW()
WHERE instance_id = $1 AND source_system = 'mainserver' AND content_type = $2`;

export const scopedProjectionSyncFailedSql = `${projectionSyncFailedSql(5, 6)}
 AND sync_scope_key = $3 AND refresh_run_id = $4::uuid;`;
export const legacyProjectionSyncFailedSql = `${projectionSyncFailedSql(4, 5)}
 AND refresh_run_id = $3::uuid;`;

export const scopedProjectionRefreshPhaseSql = `UPDATE iam.content_list_projection_sync_state
SET refresh_phase = $5, updated_at = NOW()
WHERE instance_id = $1 AND source_system = 'mainserver' AND content_type = $2
 AND sync_scope_key = $3 AND refresh_run_id = $4::uuid;`;

export const legacyProjectionRefreshPhaseSql = `UPDATE iam.content_list_projection_sync_state
SET refresh_phase = $4, updated_at = NOW()
WHERE instance_id = $1 AND source_system = 'mainserver' AND content_type = $2
 AND refresh_run_id = $3::uuid;`;

export const claimProjectionCredentialRecoverySql = `UPDATE iam.content_list_projection_sync_state
SET last_error_message = $4, updated_at = NOW()
WHERE instance_id = $1 AND source_system = 'mainserver' AND content_type = $2
 AND sync_scope_key = $3 AND last_failed_at = $5::timestamptz
 AND (last_started_at IS NULL OR last_started_at <= last_failed_at)
 AND last_error_code IN ('mainserver_credentials_missing', 'mainserver_credentials_partial', 'mainserver_credentials_stale', 'mainserver_credentials_unavailable')
 AND ($6::boolean OR last_error_message IS NULL OR last_error_message NOT LIKE '{"credentialRecovery":%')
RETURNING sync_scope_key;`;
