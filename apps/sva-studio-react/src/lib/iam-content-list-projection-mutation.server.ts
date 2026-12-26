import { randomUUID } from 'node:crypto';

import {
  buildMainserverContentMutation,
  deferMainserverMutationProjection,
  loadMainserverMutationJournal,
  recordSuccessfulExternalContentDeletion,
  recordSuccessfulExternalContentMutation,
  withInstanceScopedDb,
} from '@sva/auth-runtime/server';
import { createSdkLogger } from '@sva/server-runtime';

import {
  isMainserverContentType,
  readProjectionFailureCode,
} from './iam-content-list-api.shared.js';
import { loadTransferActorProjection } from './iam-content-list-projection-authorization.server.js';
import { reconcilePersistedMainserverProjectionRows } from './iam-content-list-projection-reconciliation.server.js';
import type {
  ContentProjectionSyncTarget,
  MainserverProjectionMutationOperation,
  MainserverProjectionRowInput,
} from './iam-content-list-projection-model.server.js';
import {
  buildProjectionLogContext,
  invalidateMainserverProjectionSnapshots,
  invalidateProjectionSiblings,
  lockMainserverProjectionType,
  markMainserverGlobalMutationSucceeded,
  markMainserverProjectionOutdated,
  markProjectionSyncFailed,
  markProjectionSyncStarted,
  upsertSingleMainserverProjectionRow,
} from './iam-content-list-projection-repository.server.js';
import { deleteMainserverProjectionRows } from './iam-content-list-projection-repository-transfer.server.js';
import {
  GENERIC_ITEMS_CONTENT_TYPE,
  assertVerifiedTransferOwner,
  assertProjectionCredentialsReady,
  buildGenericItemSiblingRow,
  enrichMutationProjectionRowWithBinding,
  loadGenericItemForSiblingRefresh,
  loadMainserverProjectionMutationRow,
  toMutationProjectionConnectionContext,
  resolveGenericItemProjectionContentType,
} from './iam-content-list-projection-source.server.js';
import {
  computeProjectionSyncStates,
  enqueueProjectionWork,
  isDurableCredentialErrorCode,
  isProjectionRefreshDue,
  triggerMainserverProjectionRefresh,
} from './iam-content-list-projection-sync.server.js';
import { studioMainserverGenericTypeRegistry } from './mainserver-generic-type-registry.server.js';

const contentProjectionLogger = createSdkLogger({
  component: 'iam-content-list-projection',
  level: 'info',
});

type MutationRefreshInput = Readonly<{
  target: ContentProjectionSyncTarget;
  operation: MainserverProjectionMutationOperation;
  entityId: string;
  row?: MainserverProjectionRowInput;
  deferred?: true;
}>;

const recordDeletionAudit = async (input: MutationRefreshInput): Promise<void> => {
  const { target, entityId } = input;
  const auditActorAccountId = target.auditActorAccountId ?? target.actorAccountId;
  if (!auditActorAccountId || !target.actorDisplayName || !target.mutationRef) return;
  await recordSuccessfulExternalContentDeletion({
    instanceId: target.instanceId,
    actorAccountId: auditActorAccountId,
    actorDisplayName: target.actorDisplayName,
    mutationRef: target.mutationRef,
    sourceSystem: 'mainserver',
    sourceEntityType: target.contentType,
    sourceEntityId: entityId,
  });
};

const deleteProjectionMutation = async (input: MutationRefreshInput): Promise<void> => {
  await recordDeletionAudit(input);
  await withInstanceScopedDb(input.target.instanceId, async (client) => {
    await lockMainserverProjectionType(client, input.target);
    await deleteMainserverProjectionRows(client, input.target, {
      kind: 'entity',
      sourceEntityId: input.entityId,
    });
    await markMainserverGlobalMutationSucceeded(client, input.target);
    await invalidateMainserverProjectionSnapshots(client, input.target);
  });
};

const recordMutationAudit = async (
  input: MutationRefreshInput,
  row: MainserverProjectionRowInput
): Promise<void> => {
  const { target } = input;
  const auditActorAccountId = target.auditActorAccountId ?? target.actorAccountId;
  if (!auditActorAccountId || !target.actorDisplayName || !target.mutationRef) return;
  if (input.operation !== 'create' && input.operation !== 'update') return;
  await recordSuccessfulExternalContentMutation(
    buildMainserverContentMutation({
      instanceId: target.instanceId,
      actorAccountId: auditActorAccountId,
      actorDisplayName: target.actorDisplayName,
      mutationRef: target.mutationRef,
      operation: input.operation,
      sourceEntityType: target.contentType,
      sourceEntityId: input.entityId,
      contentType: target.contentType,
      actingPrincipalType: target.actingPrincipalType,
      ownershipPrincipal: target.ownershipPrincipal,
      preserveExistingContentState: target.preserveExistingContentState,
      row,
    })
  );
};

const upsertProjectionMutation = async (
  input: MutationRefreshInput,
  refreshRunId: string
): Promise<Error | undefined> => {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await assertProjectionCredentialsReady(
        input.target,
        toMutationProjectionConnectionContext(input.target)
      );
      const loadedRow =
        input.row ?? (await loadMainserverProjectionMutationRow(input.target, input.entityId));
      const row = await enrichMutationProjectionRowWithBinding(input.target, loadedRow);
      assertVerifiedTransferOwner(input.target, row);
      const actorProjection = await loadTransferActorProjection(input.target, row);
      await upsertSingleMainserverProjectionRow(
        input.target,
        input.target.actorAccountId,
        row,
        refreshRunId,
        actorProjection instanceof Error ? undefined : actorProjection
      );
      if (input.deferred) await reconcilePersistedMainserverProjectionRows(input.target, [row]);
      else await recordMutationAudit(input, row);
      return actorProjection instanceof Error ? actorProjection : undefined;
    } catch (error) {
      lastError = error;
      const errorCode =
        error && typeof error === 'object' && 'code' in error
          ? (error as { code?: unknown }).code
          : undefined;
      if (typeof errorCode === 'string' && isDurableCredentialErrorCode(errorCode)) {
        throw error;
      }
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('Mainserver mutation follow-up refresh failed.');
};

const finalizeFailedMutation = async (
  input: MutationRefreshInput,
  refreshRunId: string,
  error: unknown
): Promise<void> => {
  const errorCode = readProjectionFailureCode(error);
  const errorMessage = 'Mainserver-Mutationsprojektion konnte nicht nachgeladen werden.';
  contentProjectionLogger.warn('mainserver_projection_mutation_refresh_failed', {
    ...buildProjectionLogContext(input.target, 'mutation_follow_up'),
    entity_id: input.entityId,
    error_code: errorCode,
    refresh_run_id: refreshRunId,
    operation: input.operation,
  });
  await markProjectionSyncFailed(input.target, refreshRunId, errorCode, errorMessage);
};

const isMutationFollowUpDue = async (target: ContentProjectionSyncTarget): Promise<boolean> => {
  const [syncState] = await computeProjectionSyncStates([target]);
  return isProjectionRefreshDue({
    state: syncState,
    options: { force: true, awaitCompletion: true, trigger: 'mutation_follow_up' },
  });
};

const deferMutationHistory = async (
  input: MutationRefreshInput,
  strict = false,
  pending = false
): Promise<true | undefined> => {
  if (
    (input.operation !== 'create' && input.operation !== 'update') ||
    !(input.target.auditActorAccountId ?? input.target.actorAccountId) ||
    !input.target.actorDisplayName ||
    !input.target.mutationRef
  )
    return undefined;
  const deferred = await deferMainserverMutationProjection({
    instanceId: input.target.instanceId,
    operationExternalId: input.target.mutationRef,
    ...(pending ? { pending: true } : {}),
  });
  if (!deferred && strict && input.target.ownershipPrincipal) {
    const journal = await loadMainserverMutationJournal({
      instanceId: input.target.instanceId,
      operationExternalId: input.target.mutationRef,
    });
    if (!journal?.completedSteps.includes('projection_history_reconciled')) {
      throw new Error('content_transfer_projection_reconciliation_unavailable');
    }
  }
  return deferred ? true : undefined;
};

export const refreshMainserverProjectionForMutation = async (
  input: MutationRefreshInput
): Promise<true | undefined> => {
  if (input.operation === 'delete') {
    await deleteProjectionMutation(input);
    return undefined;
  }
  const { target } = input;
  const refreshRunId = randomUUID();
  return enqueueProjectionWork(target, async () => {
    if (!(await isMutationFollowUpDue(target))) {
      return deferMutationHistory(input, true);
    }
    await markProjectionSyncStarted(target, refreshRunId, 'hot', true);
    let actorProjectionError: void | Error;
    try {
      actorProjectionError = await upsertProjectionMutation(input, refreshRunId);
    } catch (error) {
      await finalizeFailedMutation(input, refreshRunId, error);
      const errorCode =
        error && typeof error === 'object' && 'code' in error
          ? (error as { code?: unknown }).code
          : undefined;
      if (
        target.ownershipPrincipal ||
        (typeof errorCode === 'string' && isDurableCredentialErrorCode(errorCode))
      ) {
        await deferMutationHistory(input);
      }
      throw error;
    }
    if (actorProjectionError) throw actorProjectionError;
    return undefined;
  });
};

const genericItemProjectionContentTypes = [
  GENERIC_ITEMS_CONTENT_TYPE,
  ...new Set(studioMainserverGenericTypeRegistry.values()),
].filter(isMainserverContentType);

const deleteStaleGenericItemSiblingProjection = async (
  target: ContentProjectionSyncTarget,
  entityId: string,
  operation: MainserverProjectionMutationOperation
): Promise<boolean> => {
  const remove = () =>
    withInstanceScopedDb(target.instanceId, async (client) => {
      await lockMainserverProjectionType(client, target);
      const removed =
        (await deleteMainserverProjectionRows(client, target, {
          kind: 'entity',
          sourceEntityId: entityId,
        })) > 0;
      if (removed || operation === 'delete') {
        await markMainserverGlobalMutationSucceeded(client, target);
        if (operation === 'delete') await invalidateMainserverProjectionSnapshots(client, target);
      }
      return removed;
    });
  return operation === 'delete' ? remove() : enqueueProjectionWork(target, remove);
};

const refreshGenericItemProjectionSnapshots = async (
  target: ContentProjectionSyncTarget
): Promise<void> => {
  for (const contentType of genericItemProjectionContentTypes) {
    const result = await triggerMainserverProjectionRefresh(
      { ...target, contentType },
      { force: true, awaitCompletion: true, trigger: 'mutation_follow_up' }
    );
    if (!['completed', 'already_running', 'accepted'].includes(result.status))
      throw new Error('content_projection_refresh_incomplete');
  }
};

type GenericItemSiblingRefreshInput = Readonly<{
  target: ContentProjectionSyncTarget;
  operation: MainserverProjectionMutationOperation;
  entityId: string;
  deferred?: true;
}>;

export const queueConfirmedMainserverProjection = async (
  input: MutationRefreshInput,
  refresh: (input: MutationRefreshInput) => Promise<true | undefined>
): Promise<true | undefined> => {
  if (input.target.mutationRef && !(await deferMutationHistory(input, false, true))) {
    const journal =
      input.target.mutationRef &&
      (await loadMainserverMutationJournal({
        instanceId: input.target.instanceId,
        operationExternalId: input.target.mutationRef,
      }));
    if (journal && journal.completedSteps.includes('projection_history_reconciled'))
      return undefined;
    throw new Error('content_projection_refresh_incomplete');
  }
  await markMainserverProjectionOutdated(input.target.instanceId, input.target.contentType);
  void refresh({ ...input, ...(input.target.mutationRef ? { deferred: true } : {}) }).catch(
    (error: unknown) => {
      contentProjectionLogger.warn('mainserver_projection_follow_up_pending', {
        ...buildProjectionLogContext(input.target, 'mutation_follow_up'),
        entity_id: input.entityId,
        operation: input.operation,
        error_code: readProjectionFailureCode(error),
      });
    }
  );
  return true;
};

const recordGenericItemDeletionAudit = async (
  input: GenericItemSiblingRefreshInput
): Promise<void> => {
  const { target } = input;
  const auditActorAccountId = target.auditActorAccountId ?? target.actorAccountId;
  if (
    input.operation !== 'delete' ||
    !auditActorAccountId ||
    !target.actorDisplayName ||
    !target.mutationRef
  ) {
    return;
  }
  const sourceEntityTypes =
    target.contentType === 'projects.project'
      ? ['GenericItem', 'projects.project']
      : [target.contentType];
  for (const sourceEntityType of sourceEntityTypes) {
    await recordSuccessfulExternalContentDeletion({
      instanceId: target.instanceId,
      actorAccountId: auditActorAccountId,
      actorDisplayName: target.actorDisplayName,
      mutationRef: target.mutationRef,
      sourceSystem: 'mainserver',
      sourceEntityType,
      sourceEntityId: input.entityId,
    });
  }
};

export const refreshGenericItemSiblingProjections = async (
  input: GenericItemSiblingRefreshInput
): Promise<true | undefined> => {
  await recordGenericItemDeletionAudit(input);
  if (input.operation !== 'delete' && !(await isMutationFollowUpDue(input.target))) {
    return deferMutationHistory(input, true);
  }
  const loadedItem = await loadGenericItemForSiblingRefresh(
    input.target,
    input.operation,
    input.entityId
  );
  if (loadedItem.failed) {
    if (input.deferred) throw loadedItem.error;
    let deferred: true | undefined;
    if (input.target.ownershipPrincipal) {
      deferred = await deferMutationHistory(input, true);
      if (!deferred) return undefined;
    }
    await refreshGenericItemProjectionSnapshots(input.target);
    return deferred;
  }
  const resolvedContentType =
    loadedItem.item && resolveGenericItemProjectionContentType(loadedItem.item.genericType);
  const successor = genericItemProjectionContentTypes.find((type) => type === resolvedContentType);
  let removedStaleSibling = false;
  for (const contentType of genericItemProjectionContentTypes) {
    if (contentType === successor && loadedItem.item) continue;
    const removed = await deleteStaleGenericItemSiblingProjection(
      { ...input.target, contentType },
      input.entityId,
      input.operation
    );
    removedStaleSibling ||= removed;
  }
  if (input.operation === 'update' && successor && removedStaleSibling) {
    await invalidateProjectionSiblings({ ...input.target, contentType: successor });
  }

  if (!successor || !loadedItem.item) return undefined;
  const successorTarget = { ...input.target, contentType: successor };
  return refreshMainserverProjectionForMutation({
    target: successorTarget,
    operation: input.operation,
    entityId: input.entityId,
    row: buildGenericItemSiblingRow(successorTarget, loadedItem.item),
    ...(input.deferred ? { deferred: true } : {}),
  });
};
