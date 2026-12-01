import { toPayloadHash } from '@sva/server-runtime';
import type { AuthenticatedRequestContext } from '@sva/auth-runtime/server';
import {
  authorizeContentPrimitiveForUser,
  loadStaticPageOwnership,
  staticPagesContentType,
} from '@sva/auth-runtime/server';
import type { SvaMainserverInstanceConfig } from '../types.js';

const publicEndpoint = (url: string) => {
  const { origin, pathname, search } = new URL(url);
  return origin + pathname + search;
};

export const staticPageSourceId = (config: SvaMainserverInstanceConfig, name: string) =>
  toPayloadHash(
    JSON.stringify([
      publicEndpoint(config.graphqlBaseUrl),
      publicEndpoint(config.oauthTokenUrl),
      name,
    ])
  );

export type StaticPageOwnership = Awaited<ReturnType<typeof loadStaticPageOwnership>>;

export const authorizeStaticPage = (
  ctx: AuthenticatedRequestContext,
  action: 'read' | 'create' | 'update' | 'delete' | 'transfer',
  id?: string,
  ownership?: StaticPageOwnership
) =>
  authorizeContentPrimitiveForUser({
    ctx,
    action: action === 'transfer' ? 'content.transferOwnership' : `static-pages.${action}`,
    resource: {
      contentType: staticPagesContentType,
      ...(id ? { contentId: id } : {}),
      ...(ownership?.owner?.type === 'account' ? { ownerUserId: ownership.owner.id } : {}),
      ...(ownership?.owner?.type === 'organization'
        ? { ownerOrganizationId: ownership.owner.id }
        : {}),
    },
  });
