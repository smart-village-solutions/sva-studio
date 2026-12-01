import type { IamContentOwnerPrincipal } from '@sva/core';
import { loadExternalContentReferenceBySourceEntity } from './external-content-references.js';
import { recordSuccessfulExternalContentMutation } from './external-content-mutations.js';
import { resolveContentOwnerPrincipal } from './ownership-principal.js';
import {
  loadContentDetail,
  loadContentOwnershipTargets,
  transferContentOwnership,
} from './repository.js';

export const staticPagesContentType = 'static-pages.page';

const source = {
  sourceSystem: 'mainserver',
  sourceEntityType: 'StaticContentPage',
};

type PageIdentity = {
  instanceId: string;
  sourceEntityId: string;
};

const readVariantIds = (payload: unknown): readonly string[] => {
  if (typeof payload !== 'object' || payload === null || !('variantIds' in payload)) return [];
  const { variantIds } = payload;
  return Array.isArray(variantIds) && variantIds.every((value) => typeof value === 'string')
    ? variantIds
    : [];
};

export const loadStaticPageOwnership = async (input: PageIdentity) => {
  const reference = await loadExternalContentReferenceBySourceEntity({ ...input, ...source });
  if (!reference || reference.reconciliationStatus !== 'bound') return undefined;
  const item = await loadContentDetail(input.instanceId, reference.contentId);
  if (!item || item.contentType !== staticPagesContentType) return undefined;
  return {
    id: item.id,
    owner: resolveContentOwnerPrincipal(item),
    ownerDisplayName: item.ownerDisplayName,
    variantIds: readVariantIds(item.payload),
  };
};

export const recordStaticPageMutation = async (
  input: PageIdentity & {
    actorAccountId: string;
    actorDisplayName: string;
    name: string;
    variantId: string;
    variantIds: readonly string[];
    version: string | null;
    mutationRef: string;
    currentOwner?: IamContentOwnerPrincipal;
    currentOwnerDisplayName?: string;
  } & (
      | { operation: 'adopt'; initialOwner: IamContentOwnerPrincipal }
      | { operation: 'create' | 'update' | 'delete'; initialOwner?: IamContentOwnerPrincipal }
    )
) => {
  const displayOwner = input.initialOwner ?? input.currentOwner;
  const variant = input.version ? `Ab App-Version ${input.version}` : 'Standardvariante';
  const summary = {
    create: `Veröffentlicht · ${variant}`,
    update: `Bearbeitet · ${variant}`,
    delete: `Gelöscht · ${variant}`,
    adopt: 'Inhaber übertragen',
  }[input.operation];
  return recordSuccessfulExternalContentMutation({
    ...source,
    instanceId: input.instanceId,
    sourceEntityId: input.sourceEntityId,
    actorAccountId: input.actorAccountId,
    actorDisplayName: input.actorDisplayName,
    mutationRef: input.mutationRef,
    historySummary: summary,
    operation: input.operation === 'create' ? 'create' : 'update',
    contentType: staticPagesContentType,
    ...(input.operation === 'adopt' ? { ownershipPrincipal: input.initialOwner } : {}),
    ...(input.initialOwner?.type === 'organization'
      ? { organizationId: input.initialOwner.id }
      : {}),
    externalOwnershipUnassigned: !input.initialOwner,
    title: input.name,
    payload: {
      variantIds: [...input.variantIds],
      variantId: input.variantId,
      version: input.version,
      lastOperation: input.operation,
    },
    status: 'published',
    authorDisplayMode: displayOwner?.type === 'organization' ? 'organization' : 'user',
    authorDisplayName: input.currentOwnerDisplayName ?? input.actorDisplayName,
  });
};

export const transferStaticPageOwnership = transferContentOwnership;
export const listStaticPageOwnershipTargets = loadContentOwnershipTargets;
