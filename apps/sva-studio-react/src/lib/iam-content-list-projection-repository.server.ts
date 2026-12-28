import { randomUUID } from 'node:crypto';
import { readProjectionFailureCode } from './iam-content-list-api.shared.js';
import { withInstanceScopedDb } from '@sva/auth-runtime/server';

import {
  dedupeProjectionRows,
  type ContentProjectionSyncTarget,
  type MainserverProjectionRowInput,
  type ProjectionDbClient,
  type ProjectionRefreshTrigger,
  type TransferActorProjection,
} from './iam-content-list-projection-model.server.js';
import { reconcilePersistedMainserverProjectionRows } from './iam-content-list-projection-reconciliation.server.js';
import {
  buildMainserverSyncScopeKey,
  buildProjectionLogContext,
  contentProjectionLogger,
  buildProjectionTargetKey,
  loadProjectionRefreshLeader,
  loadProjectionSyncStateSchemaMode,
  loadProjectionTableSchemaMode,
  type ProjectionSyncStateSchemaMode,
  withProjectionSchemaModeRetry,
} from './iam-content-list-projection-repository-schema.server.js';
import {
  countProjectedRowsForScopeWithClient,
  hasNewerMainserverProjectionSuccess,
  invalidateMainserverProjectionSnapshots,
  lockMainserverProjectionType,
  markMainserverGlobalMutationSucceeded,
  markProjectionSyncFailed,
  markProjectionSyncStarted,
} from './iam-content-list-projection-repository-sync-state.server.js';
import {
  deleteMainserverProjectionRows,
  deleteTransferredProjectionRowsFromOtherScopes,
  reconcileProjectionOwnerCopies,
  reconcileExternalOwners,
  reconcileObservedProviders,
} from './iam-content-list-projection-repository-transfer.server.js';
import {
  buildMainserverProjectionPayloadJson,
  legacyMainserverProjectionUpsertSql,
  scopedMainserverProjectionUpsertSql,
} from './iam-content-list-projection-repository-sql.server.js';

export * from './iam-content-list-projection-repository-schema.server.js';
export * from './iam-content-list-projection-repository-sync-state.server.js';

const projectionRefreshSuperseded = () =>
  Object.assign(new Error('Ein neuerer Mainserver-Abgleich hat diesen Lauf überholt.'), {
    code: 'projection_refresh_superseded',
  });

const upsertMainserverProjectionRows = async (
  client: ProjectionDbClient,
  target: ContentProjectionSyncTarget,
  payloadJson: string
): Promise<void> => {
  await withProjectionSchemaModeRetry(target, 'table', async () => {
    const schemaMode = await loadProjectionTableSchemaMode(client, target.instanceId);
    await client.query(
      schemaMode === 'scoped'
        ? scopedMainserverProjectionUpsertSql
        : legacyMainserverProjectionUpsertSql,
      [payloadJson]
    );
  });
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

export const upsertSingleMainserverProjectionRow = async (
  target: ContentProjectionSyncTarget,
  actorAccountId: string | undefined,
  row: MainserverProjectionRowInput,
  refreshRunId: string,
  actorProjection?: TransferActorProjection
): Promise<void> => {
  await withInstanceScopedDb(target.instanceId, async (client) => {
    await lockMainserverProjectionType(client, target);
    const schemaMode = await loadProjectionSyncStateSchemaMode(client, target.instanceId);
    const leader = await loadProjectionRefreshLeader(client, target, schemaMode);
    if (leader?.refresh_run_id !== refreshRunId) {
      if (target.ownershipPrincipal) {
        throw projectionRefreshSuperseded();
      }
      return;
    }
    if (
      (await hasNewerMainserverProjectionSuccess(
        client,
        target,
        leader.generation,
        schemaMode,
        row.credentialSource
      )) ||
      (actorProjection &&
        (await hasNewerMainserverProjectionSuccess(
          client,
          { ...actorProjection.target, actingPrincipalType: undefined },
          leader.generation,
          schemaMode,
          actorProjection.row.credentialSource
        )))
    ) {
      throw projectionRefreshSuperseded();
    }
    await upsertMainserverProjectionRows(
      client,
      target,
      buildMainserverProjectionPayloadJson([row], actorAccountId, buildProjectionTargetKey(target))
    );
    await deleteTransferredProjectionRowsFromOtherScopes(client, target, row);
    if (
      actorProjection &&
      (await loadProjectionTableSchemaMode(client, target.instanceId)) === 'scoped'
    ) {
      await upsertMainserverProjectionRows(
        client,
        actorProjection.target,
        buildMainserverProjectionPayloadJson(
          [actorProjection.row],
          actorProjection.target.actorAccountId,
          buildProjectionTargetKey(actorProjection.target)
        )
      );
    }
    const projectedCount = await countProjectedRowsForScopeWithClient(client, target);
    await markMainserverProjectionSyncSucceeded(client, target, projectedCount);
    if (target.ownershipPrincipal) {
      await markMainserverGlobalMutationSucceeded(client, target);
      await invalidateMainserverProjectionSnapshots(
        client,
        target,
        buildMainserverSyncScopeKey(target)
      );
    }
  });
};

export const markMainserverProjectionSyncSucceeded = async (
  client: ProjectionDbClient,
  target: ContentProjectionSyncTarget,
  projectedCount: number,
  fullRefresh = false
): Promise<void> => {
  await withProjectionSchemaModeRetry(target, 'sync-state', async () => {
    const schemaMode = await loadProjectionSyncStateSchemaMode(client, target.instanceId);
    if (schemaMode === 'scoped') {
      await client.query(
        `
INSERT INTO iam.content_list_projection_sync_state (
  instance_id,
  source_system,
  content_type,
  sync_scope_key,
  sync_mode,
  last_started_at,
  last_succeeded_at,
  completed_generation,
  last_error_code,
  last_error_message,
  projected_count,
  snapshot_state,
  available_count,
  is_total_final,
  updated_at
)
VALUES ($1, 'mainserver', $2, $3, 'full_refresh', statement_timestamp(), CASE WHEN $5::boolean THEN statement_timestamp() END, 0, NULL, NULL, $4, CASE WHEN $5 THEN 'complete_fresh' ELSE 'empty' END, $4, $5, NOW())
ON CONFLICT (instance_id, source_system, content_type, sync_scope_key)
DO UPDATE SET
  last_started_at = CASE WHEN $5::boolean THEN iam.content_list_projection_sync_state.last_started_at ELSE statement_timestamp() END,
  last_succeeded_at = CASE WHEN $5 THEN statement_timestamp() ELSE iam.content_list_projection_sync_state.last_succeeded_at END,
  completed_generation = iam.content_list_projection_sync_state.generation,
  snapshot_invalidated = CASE WHEN $5::boolean THEN FALSE ELSE iam.content_list_projection_sync_state.snapshot_invalidated END,
  last_error_code = NULL,
  last_error_message = NULL,
  projected_count = EXCLUDED.projected_count,
  snapshot_state = CASE
    WHEN $5 OR iam.content_list_projection_sync_state.is_total_final THEN 'complete_fresh'
    ELSE 'empty'
  END,
  available_count = EXCLUDED.available_count,
  is_total_final = $5 OR iam.content_list_projection_sync_state.is_total_final,
  refresh_run_id = NULL,
  refresh_phase = NULL,
  updated_at = NOW();
      `,
        [
          target.instanceId,
          target.contentType,
          buildMainserverSyncScopeKey(target),
          projectedCount,
          fullRefresh,
        ]
      );
      return;
    }

    await client.query(
      `
INSERT INTO iam.content_list_projection_sync_state (
  instance_id,
  source_system,
  content_type,
  sync_mode,
  last_started_at,
  last_succeeded_at,
  completed_generation,
  last_error_code,
  last_error_message,
  projected_count,
  snapshot_state,
  available_count,
  is_total_final,
  updated_at
)
VALUES ($1, 'mainserver', $2, 'full_refresh', statement_timestamp(), CASE WHEN $4::boolean THEN statement_timestamp() END, 0, NULL, NULL, $3, CASE WHEN $4 THEN 'complete_fresh' ELSE 'empty' END, $3, $4, NOW())
ON CONFLICT (instance_id, source_system, content_type)
DO UPDATE SET
  last_started_at = CASE WHEN $4::boolean THEN iam.content_list_projection_sync_state.last_started_at ELSE statement_timestamp() END,
  last_succeeded_at = CASE WHEN $4 THEN statement_timestamp() ELSE iam.content_list_projection_sync_state.last_succeeded_at END,
  completed_generation = iam.content_list_projection_sync_state.generation,
  snapshot_invalidated = CASE WHEN $4::boolean THEN FALSE ELSE iam.content_list_projection_sync_state.snapshot_invalidated END,
  last_error_code = NULL,
  last_error_message = NULL,
  projected_count = EXCLUDED.projected_count,
  snapshot_state = CASE
    WHEN $4 OR iam.content_list_projection_sync_state.is_total_final THEN 'complete_fresh'
    ELSE 'empty'
  END,
  available_count = EXCLUDED.available_count,
  is_total_final = $4 OR iam.content_list_projection_sync_state.is_total_final,
  refresh_run_id = NULL,
  refresh_phase = NULL,
  updated_at = NOW();
    `,
      [target.instanceId, target.contentType, projectedCount, fullRefresh]
    );
  });
};

type ProgressiveProjectionPersistenceInput = Readonly<{
  readonly target: ContentProjectionSyncTarget;
  readonly keycloakSubject: string;
  readonly actorAccountId: string | undefined;
  readonly rows: readonly MainserverProjectionRowInput[];
  readonly finalize: boolean;
  readonly page: number;
  readonly refreshRunId: string;
  readonly skippedInvalidCount: number;
  readonly refreshCredentialSource?: 'user' | 'organization';
}>;

const updateProjectionRefreshProgress = async (
  client: ProjectionDbClient,
  input: ProgressiveProjectionPersistenceInput,
  schemaMode: ProjectionSyncStateSchemaMode,
  availableCount: number
): Promise<void> => {
  await client.query(
    schemaMode === 'scoped'
      ? `UPDATE iam.content_list_projection_sync_state
         SET snapshot_state = CASE WHEN last_succeeded_at IS NULL THEN 'partial_running' ELSE 'complete_refreshing' END,
             completed_page = GREATEST(completed_page, $5), available_count = $6,
             skipped_invalid_count = $7, is_total_final = FALSE, updated_at = NOW()
         WHERE instance_id = $1 AND source_system = 'mainserver' AND content_type = $2
           AND sync_scope_key = $3 AND (refresh_run_id = $4::uuid OR refresh_run_id IS NULL);`
      : `UPDATE iam.content_list_projection_sync_state
         SET snapshot_state = CASE WHEN last_succeeded_at IS NULL THEN 'partial_running' ELSE 'complete_refreshing' END,
             completed_page = GREATEST(completed_page, $4), available_count = $5,
             skipped_invalid_count = $6, is_total_final = FALSE, updated_at = NOW()
         WHERE instance_id = $1 AND source_system = 'mainserver' AND content_type = $2
           AND (refresh_run_id = $3::uuid OR refresh_run_id IS NULL);`,
    schemaMode === 'scoped'
      ? [
          input.target.instanceId,
          input.target.contentType,
          buildMainserverSyncScopeKey(input.target),
          input.refreshRunId,
          input.page,
          availableCount,
          input.skippedInvalidCount,
        ]
      : [
          input.target.instanceId,
          input.target.contentType,
          input.refreshRunId,
          input.page,
          availableCount,
          input.skippedInvalidCount,
        ]
  );
};

const finalizeProgressiveProjectionRefresh = async (
  client: ProjectionDbClient,
  input: ProgressiveProjectionPersistenceInput,
  rows: readonly MainserverProjectionRowInput[]
): Promise<void> => {
  if (!input.finalize || input.skippedInvalidCount !== 0) return;
  await reconcileProjectionOwnerCopies(
    client,
    input.target,
    rows,
    input.refreshCredentialSource,
    input.actorAccountId
  );
  await deleteMainserverProjectionRows(
    client,
    input.target,
    // A rejected older observation does not mean the newer row was deleted.
    input.rows.length === 0
      ? { kind: 'all' }
      : { kind: 'except', retainedEntityIds: input.rows.map((row) => row.sourceEntityId) },
    input.refreshCredentialSource
  );
  const projectedCount = await countProjectedRowsForScopeWithClient(client, input.target);
  await markMainserverProjectionSyncSucceeded(client, input.target, projectedCount, true);
};

export const persistMainserverProjectionRowsProgressively = async (
  input: ProgressiveProjectionPersistenceInput
): Promise<boolean> => {
  const dedupedRows = dedupeProjectionRows(input.rows, input.keycloakSubject);
  let progressPersisted = false;
  let superseded = false;
  await withInstanceScopedDb(input.target.instanceId, async (client) => {
    await lockMainserverProjectionType(client, input.target);
    await withProjectionSchemaModeRetry(input.target, 'sync-state', async () => {
      const schemaMode = await loadProjectionSyncStateSchemaMode(client, input.target.instanceId);
      const leader = await loadProjectionRefreshLeader(client, input.target, schemaMode);
      if (leader?.refresh_run_id !== input.refreshRunId) return;
      if (
        await hasNewerMainserverProjectionSuccess(
          client,
          input.target,
          leader.generation,
          schemaMode,
          input.refreshCredentialSource
        )
      ) {
        superseded = true;
        return;
      }

      const observation = await reconcileExternalOwners(client, input.target, input.rows);
      const accepted = dedupeProjectionRows(observation.accepted, input.keycloakSubject);
      if (accepted.length) {
        const projectionPayloadJson = buildMainserverProjectionPayloadJson(
          accepted,
          input.actorAccountId,
          buildProjectionTargetKey(input.target)
        );
        await upsertMainserverProjectionRows(client, input.target, projectionPayloadJson);
      }
      const availableCount = await countProjectedRowsForScopeWithClient(client, input.target);
      await updateProjectionRefreshProgress(client, input, schemaMode, availableCount);
      await finalizeProgressiveProjectionRefresh(client, input, accepted);
      if (observation.invalidate)
        await invalidateMainserverProjectionSnapshots(client, input.target);
      progressPersisted = true;
    });
  });
  if (superseded) {
    await markProjectionSyncFailed(
      input.target,
      input.refreshRunId,
      'projection_refresh_superseded',
      'Ein neuerer Mainserver-Abgleich hat diesen Lauf überholt.'
    );
    throw projectionRefreshSuperseded();
  }
  if (progressPersisted && dedupedRows.length) {
    await reconcilePersistedMainserverProjectionRows(input.target, dedupedRows);
  }
  return progressPersisted;
};

export const registerProjectionRun = async (
  target: ContentProjectionSyncTarget,
  trigger: ProjectionRefreshTrigger,
  elapsedMs: () => number
): Promise<string> => {
  const refreshRunId = randomUUID();
  const context = { ...buildProjectionLogContext(target, trigger), refresh_run_id: refreshRunId };
  try {
    await markProjectionSyncStarted(target, refreshRunId, 'hot');
  } catch (error) {
    contentProjectionLogger.error('mainserver_projection_registration_failed', {
      ...context,
      elapsed_ms: elapsedMs(),
      error_code: readProjectionFailureCode(error),
    });
    throw error;
  }
  contentProjectionLogger.info('mainserver_projection_started', context);
  return refreshRunId;
};
