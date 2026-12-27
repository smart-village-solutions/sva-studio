import { toPayloadHash } from '@sva/server-runtime';
import type { AuthenticatedRequestContext } from '@sva/auth-runtime/server';
import {
  authorizeContentPrimitiveForUser,
  loadStaticPageOwnership,
  staticPagesContentType,
} from '@sva/auth-runtime/server';

export const staticPageSourceId = (interfaceId: string, name: string) =>
  toPayloadHash(JSON.stringify([interfaceId, name]));

export type StaticPageOwnership = Awaited<ReturnType<typeof loadStaticPageOwnership>>;

export const exactStaticPageOwnership = (ownership: StaticPageOwnership, id: string) =>
  ownership?.variantIds.includes(id) ? ownership : undefined;

export const hasTransferVariants = (
  variantIds: readonly string[],
  currentId: string,
  ownership: StaticPageOwnership
) => variantIds.includes(currentId) && !ownership?.variantIds.some((id) => !variantIds.includes(id));

export const completeStaticPageOwnership = (
  family: readonly { id: string }[],
  ownership: StaticPageOwnership
) => family.every(({ id }) => exactStaticPageOwnership(ownership, id)) ? ownership : undefined;

export const authorizeStaticPage = (
  ctx: AuthenticatedRequestContext,
  action: 'read' | 'create' | 'update' | 'delete' | 'transfer',
  id?: string,
  ownership?: StaticPageOwnership,
  deferOwnershipCheck = false
) =>
  authorizeContentPrimitiveForUser({
    ctx,
    action: action === 'transfer' ? 'content.transferOwnership' : `static-pages.${action}`,
    credentialVisibleCompatibility: action === 'read' && (!id || deferOwnershipCheck),
    resource: {
      contentType: staticPagesContentType,
      ...(id ? { contentId: id } : {}),
      ...(ownership?.owner?.type === 'account' ? { ownerUserId: ownership.owner.id } : {}),
      ...(ownership?.owner?.type === 'organization'
        ? { ownerOrganizationId: ownership.owner.id }
        : {}),
    },
  });
