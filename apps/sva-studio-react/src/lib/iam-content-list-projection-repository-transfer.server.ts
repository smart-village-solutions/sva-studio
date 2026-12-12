import type {
  ContentProjectionSyncTarget,
  MainserverProjectionRowInput,
  ProjectionDbClient,
} from './iam-content-list-projection-model.server.js';
import {
  buildProjectionTargetKey,
  buildRefreshDeletionScopeKeys,
  loadProjectionTableSchemaMode,
  withProjectionSchemaModeRetry,
} from './iam-content-list-projection-repository-schema.server.js';

import { buildMainserverProjectionPayloadJson } from './iam-content-list-projection-repository-sql.server.js';

type ProjectionDeleteSelector =
  | Readonly<{ kind: 'all' }>
  | Readonly<{ kind: 'except'; retainedEntityIds: readonly string[] }>
  | Readonly<{ kind: 'entity'; sourceEntityId: string }>;

export const deleteMainserverProjectionRows = async (
  client: ProjectionDbClient,
  target: ContentProjectionSyncTarget,
  selector: ProjectionDeleteSelector,
  refreshCredentialSource?: 'user' | 'organization'
): Promise<number> => {
  return withProjectionSchemaModeRetry(target, 'table', async () => {
    const schemaMode = await loadProjectionTableSchemaMode(client, target.instanceId);
    const values: unknown[] = [target.instanceId, target.contentType];
    const predicates = [
      'projection.instance_id = $1',
      "projection.source_system = 'mainserver'",
      'projection.content_type = $2',
    ];
    if (schemaMode === 'scoped' && selector.kind !== 'entity') {
      values.push(buildRefreshDeletionScopeKeys(target, refreshCredentialSource));
      predicates.push(`projection.projection_scope_key = ANY($${values.length}::text[])`);
      if (refreshCredentialSource) {
        values.push(buildProjectionTargetKey({ ...target, actingPrincipalType: undefined }));
        const unscopedKeyParameter = values.length;
        values.push(refreshCredentialSource);
        predicates.push(
          `(projection.projection_scope_key <> $${unscopedKeyParameter} OR projection.credential_source = $${values.length})`
        );
      }
    }
    if (selector.kind !== 'all') {
      values.push(target.contentType);
      predicates.push(`projection.source_entity_type = $${values.length}`);
      if (selector.kind === 'entity') {
        values.push(selector.sourceEntityId);
        predicates.push(`projection.source_entity_id = $${values.length}`);
      } else {
        values.push(selector.retainedEntityIds);
        predicates.push(`NOT (projection.source_entity_id = ANY($${values.length}::text[]))`);
      }
    }
    const result = await client.query(
      `
DELETE FROM iam.content_list_projection AS projection
WHERE ${predicates.join('\n  AND ')};
    `,
      values
    );
    return result.rowCount ?? 0;
  });
};

export const deleteTransferredProjectionRowsFromOtherScopes = async (
  client: ProjectionDbClient,
  target: ContentProjectionSyncTarget,
  row: MainserverProjectionRowInput
): Promise<void> => {
  if (!target.ownershipPrincipal) return;
  await withProjectionSchemaModeRetry(target, 'table', async () => {
    if ((await loadProjectionTableSchemaMode(client, target.instanceId)) !== 'scoped') return;
    await client.query(
      `DELETE FROM iam.content_list_projection
       WHERE instance_id = $1
         AND source_system = 'mainserver'
         AND content_type = $2
         AND source_entity_type = $3
         AND source_entity_id = $4
         AND projection_scope_key <> $5;`,
      [
        target.instanceId,
        target.contentType,
        row.sourceEntityType,
        row.sourceEntityId,
        buildProjectionTargetKey(target),
      ]
    );
  });
};

const reconcileProjectionOwnerCopiesSql = `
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

export const reconcileProjectionOwnerCopies = async (
  client: ProjectionDbClient,
  target: ContentProjectionSyncTarget,
  rows: readonly MainserverProjectionRowInput[],
  refreshCredentialSource: 'user' | 'organization' | undefined,
  actorAccountId: string | undefined
): Promise<void> => {
  if (
    rows.length === 0 ||
    !refreshCredentialSource ||
    (await loadProjectionTableSchemaMode(client, target.instanceId)) !== 'scoped'
  ) return;
  const scopeKey = buildProjectionTargetKey(target);
  await client.query(reconcileProjectionOwnerCopiesSql, [
    target.instanceId,
    target.contentType,
    buildRefreshDeletionScopeKeys(target, refreshCredentialSource).filter((key) => key !== scopeKey),
    buildMainserverProjectionPayloadJson(rows, actorAccountId, scopeKey),
  ]);
};
