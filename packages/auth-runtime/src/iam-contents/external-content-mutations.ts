import type {
  ContentJsonValue,
  IamContentAuthorDisplayMode,
  IamContentOwnerPrincipal,
  IamContentStatus,
} from '@sva/core';

import { withInstanceScopedDb } from '../iam-account-management/shared.js';
import {
  loadExternalContentReferenceBySourceEntity,
  updateExternalContentCore,
} from './external-content-references.js';
import { createBoundContent, removeExternalCoreFromIamProjection } from './external-content-create.js';

import { insertContentHistory } from './repository-shared.js';
import { updateContentRevisionRefs } from './repository-write-helpers.js';

export type SuccessfulExternalContentMutation = Readonly<{
  instanceId: string;
  actorAccountId: string;
  actorDisplayName: string;
  mutationRef: string;
  historySummary?: string;
  operation: 'create' | 'update';
  sourceSystem: string;
  sourceEntityType: string;
  sourceEntityId: string;
  contentType: string;
  organizationId?: string;
  ownershipPrincipal?: IamContentOwnerPrincipal;
  confirmedExternalOwner?: IamContentOwnerPrincipal;
  externalOwnershipUnassigned?: boolean;
  preserveExistingContentState?: boolean;
  title: string;
  payload: ContentJsonValue;
  status: IamContentStatus;
  publishedAt?: string;
  authorDisplayMode: IamContentAuthorDisplayMode;
  authorDisplayName: string;
}>;

const updateExistingContent = async (
  input: SuccessfulExternalContentMutation,
  contentId: string
): Promise<string> => {
  const preserveExistingContentState =
    Boolean(input.ownershipPrincipal) || input.preserveExistingContentState === true;
  await updateExternalContentCore({
    instanceId: input.instanceId,
    actorAccountId: input.actorAccountId,
    actorDisplayName: input.actorDisplayName,
    mutationRef: input.mutationRef,
    ...(input.historySummary ? { historySummary: input.historySummary } : {}),
    contentId,
    confirmedExternalOwner: input.ownershipPrincipal,
    preserveExistingContentState,
    ...(preserveExistingContentState
      ? {}
      : {
          title: input.title,
          payload: input.payload,
          status: input.status,
          publishedAt: input.publishedAt,
        }),
    authorDisplayMode: input.authorDisplayMode,
    authorDisplayName: input.authorDisplayName,
  });
  await withInstanceScopedDb(input.instanceId, (client) =>
    removeExternalCoreFromIamProjection(client, input.instanceId, contentId)
  );
  return contentId;
};

const updateProjectTransferReferences = async (
  input: SuccessfulExternalContentMutation
): Promise<string | undefined> => {
  if (input.contentType !== 'projects.project' || !input.ownershipPrincipal) return undefined;
  const references = await Promise.all(
    (['GenericItem', 'projects.project'] as const).map((sourceEntityType) =>
      loadExternalContentReferenceBySourceEntity({
        ...input,
        sourceEntityType,
        exactSourceEntityType: true,
      })
    )
  );
  const contentIds = [...new Set(references.flatMap((reference) =>
    reference ? [reference.contentId] : []
  ))];
  for (const contentId of contentIds) await updateExistingContent(input, contentId);
  return contentIds[0];
};

const preserveFullProjectCore = async (
  input: SuccessfulExternalContentMutation
): Promise<string | undefined> => {
  if (input.contentType !== 'projects.project' || input.ownershipPrincipal) return undefined;
  const canonicalReference = await loadExternalContentReferenceBySourceEntity({
    ...input,
    sourceEntityType: 'GenericItem',
  });
  if (!canonicalReference) return undefined;
  if (input.operation === 'create' &&
      canonicalReference.operationExternalId === input.mutationRef) {
    return canonicalReference.contentId;
  }
  const coreUpdated = await withInstanceScopedDb(input.instanceId, async (client) => {
    const result = await client.query<{ updated: boolean }>(
      `SELECT completed_steps ? 'project_core_updated' AS updated
       FROM iam.mainserver_mutation_journal
       WHERE instance_id = $1 AND operation_external_id = $2
         AND provider_outcome = 'succeeded' LIMIT 1;`,
      [input.instanceId, input.mutationRef]
    );
    return result.rows[0]?.updated === true;
  });
  if (!coreUpdated) throw new Error('project_core_full_update_unverified');
  return canonicalReference.contentId;
};

const isStaticPageAdoption = (input: SuccessfulExternalContentMutation) =>
  input.contentType === 'static-pages.page' && input.ownershipPrincipal !== undefined;

export const recordSuccessfulExternalContentMutation = async (
  input: SuccessfulExternalContentMutation
): Promise<string> => {
  if (isStaticPageAdoption(input)) {
    return (await createBoundContent(input)).contentId;
  }
  const transferredProjectContentId = await updateProjectTransferReferences(input);
  if (transferredProjectContentId) return transferredProjectContentId;
  const mutation = input.contentType === 'projects.project' && input.ownershipPrincipal
      ? { ...input, sourceEntityType: 'GenericItem' }
      : input;
  const existingReference =
    (await loadExternalContentReferenceBySourceEntity({
      ...mutation,
      exactSourceEntityType: input.contentType === 'projects.project' && !input.ownershipPrincipal,
    })) ??
    (mutation !== input ? await loadExternalContentReferenceBySourceEntity(input) : undefined);
  if (existingReference?.sourceEntityType === 'projects.project' &&
      input.contentType === 'projects.project' && !input.ownershipPrincipal) {
    const canonicalContentId = await preserveFullProjectCore(input);
    if (canonicalContentId) return canonicalContentId;
  }
  if (existingReference) return updateExistingContent(mutation, existingReference.contentId);
  const preservedProjectContentId = await preserveFullProjectCore(input);
  if (preservedProjectContentId) return preservedProjectContentId;
  if (mutation.preserveExistingContentState) {
    throw new Error('external_content_core_reference_required_for_owner_only_replay');
  }
  const resolved = await createBoundContent(mutation);
  if (resolved.skipUpdate) {
    const verified = await preserveFullProjectCore(input);
    if (!verified) throw new Error('project_core_full_update_unverified');
    return verified;
  }
  return resolved.created ? resolved.contentId : updateExistingContent(mutation, resolved.contentId);
};

export const recordSuccessfulExternalContentDeletion = async (
  input: Readonly<{
    instanceId: string;
    actorAccountId: string;
    actorDisplayName: string;
    mutationRef: string;
    sourceSystem: string;
    sourceEntityType: string;
    sourceEntityId: string;
  }>
): Promise<boolean> => {
  const reference = await loadExternalContentReferenceBySourceEntity({
    ...input,
    exactSourceEntityType: true,
  });
  if (!reference) return false;

  return withInstanceScopedDb(input.instanceId, async (client) => {
    const content = await client.query<{
      readonly payload_json: ContentJsonValue;
      readonly status: IamContentStatus;
    }>(
      `SELECT payload_json, status
       FROM iam.contents
       WHERE instance_id = $1 AND id = $2::uuid
       FOR UPDATE;`,
      [input.instanceId, reference.contentId]
    );
    const current = content.rows[0];
    if (!current) return false;

    const historyId = await insertContentHistory(client, {
      instanceId: input.instanceId,
      contentId: reference.contentId,
      actorAccountId: input.actorAccountId,
      actorDisplayName: input.actorDisplayName,
      action: 'status_changed',
      changedFields: ['status'],
      previousStatus: current.status,
      nextStatus: 'archived',
      summary: 'Inhalt im Mainserver gelöscht',
      snapshot: current.payload_json,
      mutationRef: input.mutationRef,
    });
    await client.query(
      `UPDATE iam.contents
       SET status = 'archived', updater_account_id = $3::uuid, updated_at = NOW()
       WHERE instance_id = $1 AND id = $2::uuid;`,
      [input.instanceId, reference.contentId, input.actorAccountId]
    );
    await updateContentRevisionRefs(client, input.instanceId, reference.contentId, historyId);
    await removeExternalCoreFromIamProjection(client, input.instanceId, reference.contentId);
    return true;
  });
};
