import { withInstanceScopedDb } from '@sva/auth-runtime/server';
import {
  invalidateMainserverProjectionSnapshots,
  lockMainserverProjectionType,
} from './iam-content-list-projection-repository-sync-state.server.js';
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
  )
    return;
  const scopeKey = buildProjectionTargetKey(target);
  await client.query(reconcileProjectionOwnerCopiesSql, [
    target.instanceId,
    target.contentType,
    buildRefreshDeletionScopeKeys(target, refreshCredentialSource).filter(
      (key) => key !== scopeKey
    ),
    buildMainserverProjectionPayloadJson(rows, actorAccountId, scopeKey),
  ]);
};

const matchesProjectionTarget = (
  row: MainserverProjectionRowInput,
  target: ContentProjectionSyncTarget
) =>
  row.instanceId === target.instanceId &&
  row.sourceEntityType === target.contentType &&
  row.contentType === target.contentType;

// Called under the projection type lock, before an upsert can replace newer evidence.
// Never wait for a Studio transfer here: its follow-up needs the same projection lock.
export const reconcileExternalOwners = async (
  client: ProjectionDbClient,
  target: ContentProjectionSyncTarget,
  rows: readonly MainserverProjectionRowInput[]
): Promise<{ accepted: readonly MainserverProjectionRowInput[]; invalidate: boolean }> => {
  const { contentType } = target;
  if (
    target.mutationRef ||
    target.ownershipPrincipal ||
    ['static-pages.page', 'vouchers.voucher', 'poi.point-of-interest'].includes(contentType)
  ) {
    return { accepted: rows, invalidate: false };
  }
  const observations = new Map<
    string,
    { entity: string; provider: string; name?: string; version: string }
  >();
  const blocked = new Set<string>();
  for (const row of rows) {
    if (!matchesProjectionTarget(row, target)) throw new Error('projection_identity_mismatch');
    const provider = row.sourceDataProviderId?.trim();
    if (row.authorizationMode !== 'exact' || !provider || !row.credentialFingerprint) continue;
    // The epoch fallback is readable list data, never a source version for ownership.
    if (!(Date.parse(row.updatedAt) > 0)) continue;
    const entity = row.sourceEntityId;
    const previous = observations.get(entity);
    if (previous && (previous.provider !== provider || previous.version !== row.updatedAt)) {
      blocked.add(entity);
      continue;
    }
    observations.set(entity, {
      entity,
      provider,
      name: row.sourceDataProviderName?.trim(),
      version: row.updatedAt,
    });
  }
  for (const entity of blocked) observations.delete(entity);
  const outcomes = observations.size
    ? await reconcileObservedProviders(client, target, [...observations.values()])
    : [];
  for (const outcome of outcomes) if (outcome.blocked) blocked.add(outcome.entity);
  const byEntity = new Map(outcomes.map((outcome) => [outcome.entity, outcome]));
  return {
    accepted: rows
      .filter((row) => {
        const observed = observations.get(row.sourceEntityId);
        return (
          !blocked.has(row.sourceEntityId) && (!observed || observed.version === row.updatedAt)
        );
      })
      .map((row) => {
        const current = byEntity.get(row.sourceEntityId);
        if (!current) return row;
        return {
          ...row,
          ownerUserId: row.ownerUserId === current.next_user ? row.ownerUserId : undefined,
          ownerOrganizationId:
            row.ownerOrganizationId === current.next_org ? row.ownerOrganizationId : undefined,
          sourceDataProviderName: current.display_name ?? undefined,
        };
      }),
    invalidate: blocked.size > 0 || outcomes.some((row) => row.changed),
  };
};

export const reconcileObservedProviders = async (
  client: ProjectionDbClient,
  { instanceId, contentType }: Pick<ContentProjectionSyncTarget, 'instanceId' | 'contentType'>,
  observations: readonly { entity: string; provider: string; name?: string; version: string }[]
) => {
  const result = await client.query<{
    entity: string;
    blocked: boolean;
    changed: boolean;
    next_user: string | null;
    next_org: string | null;
    display_name: string | null;
  }>(
    `
WITH observed AS (
  SELECT * FROM jsonb_to_recordset($3::jsonb) AS o(entity text, provider text, name text, version timestamptz)
), connection AS (
  SELECT encode(sha256(convert_to(jsonb_build_array(id, public_config_json->>'graphqlBaseUrl',
      public_config_json->>'oauthTokenUrl')::text, 'UTF8')), 'hex') AS mainserver_config_ref
  FROM iam.instance_external_interfaces
  WHERE instance_id = $1 AND type_key = 'sva_mainserver' AND is_default AND enabled
    AND nullif(public_config_json->>'graphqlBaseUrl', '') IS NOT NULL
    AND nullif(public_config_json->>'oauthTokenUrl', '') IS NOT NULL
  FOR SHARE
), candidates AS MATERIALIZED (
  SELECT o.*, r.id AS reference, r.content_id, r.confirmed_provider_id AS previous,
    r.confirmed_provider_version AS previous_version, i.mainserver_config_ref,
    c.owner_user_id, c.owner_organization_id, c.organization_id, c.payload_json, c.status,
    CASE WHEN b.verified THEN b.next_user END AS next_user,
    CASE WHEN b.verified THEN b.next_org END AS next_org,
    coalesce(nullif(o.name,''), CASE WHEN r.confirmed_provider_id = o.provider
      THEN r.confirmed_provider_name END) AS display_name,
    r.confirmed_provider_name AS previous_name,
    (r.confirmed_provider_version IS NOT NULL AND
       (r.confirmed_mainserver_config_ref IS DISTINCT FROM i.mainserver_config_ref
        OR r.confirmed_provider_version > o.version
        OR (r.confirmed_provider_version = o.version AND r.confirmed_provider_id <> o.provider)))
    OR i.mainserver_config_ref IS NULL
    OR EXISTS (
      SELECT 1 FROM iam.content_list_projection p
      WHERE p.instance_id = $1 AND p.source_system = 'mainserver' AND p.content_type = $2
        AND p.source_entity_type = $2 AND p.source_entity_id = o.entity
        AND (p.updated_at > o.version OR
          (p.updated_at = o.version AND p.source_data_provider_id <> o.provider)))
    OR EXISTS (
      SELECT 1 FROM iam.mainserver_mutation_journal j
      WHERE j.instance_id = $1 AND j.action_id = 'content.transferOwnership'
        AND j.content_type IN ($2, $4)
        AND (j.content_id IN (o.entity, c.id::text) OR j.preimage->>'id' = o.entity)
        AND j.provider_outcome <> 'failed' AND j.reconciliation_status <> 'complete')
    OR NOT pg_try_advisory_xact_lock(hashtext($1), hashtext($2 || ':' || o.entity))
    OR NOT pg_try_advisory_xact_lock(hashtext($1), hashtext($2 || ':' || c.id::text))
    OR NOT pg_try_advisory_xact_lock(hashtext($1), hashtext(c.id::text))
    OR NOT pg_try_advisory_xact_lock(hashtext($1), hashtext('mainserver-data-provider:' || o.provider))
    AS blocked
  FROM observed o
  JOIN iam.external_content_references r ON r.instance_id = $1 AND r.source_system = 'mainserver'
    AND r.source_entity_type = CASE WHEN $2 = 'projects.project' THEN 'GenericItem' ELSE $2 END
    AND r.source_entity_id = o.entity AND r.reconciliation_status = 'bound'
  JOIN iam.contents c ON c.instance_id = r.instance_id AND c.id = r.content_id
    AND c.content_type = $2 AND c.deletion_lifecycle_state = 'active'
  LEFT JOIN connection i ON TRUE
  LEFT JOIN LATERAL (
    SELECT count(*) = 1 AND bool_and(binding.status = 'verified')
      AND count(coalesce(a.id, org.id)) = 1 AS verified,
      max(a.id::text)::uuid AS next_user, max(org.id::text)::uuid AS next_org
    FROM iam.mainserver_data_provider_bindings binding
    LEFT JOIN iam.accounts a ON a.instance_id = $1 AND binding.principal_type = 'user'
      AND NOT a.is_technical_account AND a.id = binding.principal_id AND a.deletion_lifecycle_state = 'active'
      AND a.permanently_deleted_at IS NULL AND a.soft_deleted_at IS NULL
    LEFT JOIN iam.organizations org ON org.instance_id = $1 AND binding.principal_type = 'organization'
      AND org.id = binding.principal_id
    WHERE binding.instance_id = $1 AND binding.data_provider_id = o.provider
      AND binding.status IN ('verified','conflict','pending')
  ) b ON TRUE
  FOR UPDATE OF r, c
), confirmed AS (
  UPDATE iam.external_content_references r
  SET confirmed_provider_id = x.provider, confirmed_provider_name = x.display_name, confirmed_provider_version = x.version,
      confirmed_mainserver_config_ref = x.mainserver_config_ref
  FROM candidates x WHERE r.id = x.reference AND NOT x.blocked
    AND (x.previous_version IS NULL OR x.version > x.previous_version
      OR x.display_name IS DISTINCT FROM x.previous_name
      OR (x.owner_user_id, x.owner_organization_id, x.organization_id)
        IS DISTINCT FROM (x.next_user, x.next_org, x.next_org))
  RETURNING x.*
), changes AS MATERIALIZED (
  SELECT *, gen_random_uuid() AS history_id,
    previous IS NOT NULL AND previous <> provider AS external_change
  FROM confirmed x
  WHERE (owner_user_id, owner_organization_id, organization_id)
    IS DISTINCT FROM (next_user, next_org, next_org)
    OR (previous IS NULL AND next_user IS NULL AND next_org IS NULL)
    OR (previous <> provider AND provider IS DISTINCT FROM (
      -- A completed Studio transfer already recorded the change. Older transfers
      -- cannot explain a return to the same provider after a later observation.
      SELECT j.observed_data_provider_id
      FROM iam.content_history h
      LEFT JOIN iam.mainserver_mutation_journal j ON j.instance_id = h.instance_id
        AND j.operation_external_id = h.mutation_ref AND j.action_id = 'content.transferOwnership'
        AND j.provider_outcome = 'succeeded' AND j.reconciliation_status = 'complete'
      WHERE h.instance_id = $1 AND h.content_id = x.content_id
        AND (h.origin = 'mainserver' OR j.id IS NOT NULL)
      ORDER BY h.created_at DESC, h.id DESC LIMIT 1
    ))
), history AS (
  INSERT INTO iam.content_history
    (id, instance_id, content_id, actor_display_name, action, changed_fields, previous_status,
     next_status, summary, snapshot_json, origin, coverage, created_at)
  SELECT history_id, $1, content_id, 'Mainserver', 'updated',
    array_remove(ARRAY[
      CASE WHEN owner_user_id IS DISTINCT FROM next_user THEN 'ownerUserId' END,
      CASE WHEN owner_organization_id IS DISTINCT FROM next_org THEN 'ownerOrganizationId' END,
      CASE WHEN organization_id IS DISTINCT FROM next_org THEN 'organizationId' END,
      CASE WHEN previous IS DISTINCT FROM provider THEN 'sourceDataProviderId' END
    ], NULL),
    status, status,
    CASE WHEN external_change THEN 'Externe Änderung des Inhabers' ELSE 'Abgleich des Inhabers' END,
    payload_json, 'mainserver', 'ownership_observation', statement_timestamp()
  FROM changes
), audit AS (
  INSERT INTO iam.activity_logs (instance_id, event_type, payload)
  SELECT $1, CASE WHEN external_change THEN 'iam.content.external_owner_changed'
    ELSE 'iam.content.owner_reconciled' END,
    jsonb_build_object('content_id', content_id, 'history_id', history_id,
      'previous_provider', previous, 'provider', provider, 'source_version', version,
      'previous_user', owner_user_id, 'previous_organization', owner_organization_id,
      'next_user', next_user, 'next_organization', next_org)
  FROM changes
), applied AS (
  UPDATE iam.contents c SET owner_user_id = x.next_user, owner_organization_id = x.next_org,
    organization_id = x.next_org, owner_subject_id = NULL, updater_account_id = NULL, updated_at = statement_timestamp(),
    history_ref = x.history_id::text, current_revision_ref = x.history_id::text
  FROM changes x WHERE c.instance_id = $1 AND c.id = x.content_id
  RETURNING x.entity
), removed AS (
  DELETE FROM iam.content_list_projection p USING candidates x
  WHERE p.instance_id = $1 AND p.source_system = 'mainserver' AND p.content_type = $2
    AND p.source_entity_type = $2 AND p.source_entity_id = x.entity
    AND isfinite(x.version) AND x.mainserver_config_ref IS NOT NULL
    AND (
      (p.source_data_provider_id IS DISTINCT FROM x.provider
        AND (p.updated_at < x.version OR (x.blocked AND p.updated_at = x.version)))
      OR (NOT x.blocked AND p.updated_at <= x.version AND (
        (p.owner_user_id IS NOT NULL AND p.owner_user_id IS DISTINCT FROM x.next_user)
        OR (p.owner_organization_id IS NOT NULL AND p.owner_organization_id IS DISTINCT FROM x.next_org)
      ))
    )
    AND (x.previous_version IS NULL OR x.previous_version <= x.version)
  RETURNING x.entity
)
SELECT x.entity, x.blocked, x.next_user, x.next_org, x.display_name,
  EXISTS (SELECT FROM applied WHERE entity = x.entity)
  OR EXISTS (SELECT FROM removed WHERE entity = x.entity) AS changed
FROM candidates x`,
    [instanceId, contentType, JSON.stringify(observations), 'generic-items.generic-item']
  );
  return result.rows;
};

export const reconcileMainserverDetail = async (
  target: Pick<ContentProjectionSyncTarget, 'instanceId' | 'contentType'>,
  observation: { entity: string; provider: string; name?: string; version: string }
): Promise<void> => {
  await withInstanceScopedDb(target.instanceId, async (client) => {
    await lockMainserverProjectionType(client, target);
    const outcomes = await reconcileObservedProviders(client, target, [observation]);
    if (outcomes.some((row) => row.changed || row.blocked))
      await invalidateMainserverProjectionSnapshots(client, target);
  });
};
