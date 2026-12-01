import { createHash } from 'node:crypto';
import type { AuthenticatedRequestContext } from '@sva/auth-runtime/server';
import {
  authorizeContentPrimitiveForUser,
  loadStaticPageOwnership,
  staticPagesContentType,
} from '@sva/auth-runtime/server';
import type { SvaMainserverInstanceConfig } from '../types.js';

export const staticPageSourceId = (config: SvaMainserverInstanceConfig, name: string) =>
  createHash('sha256')
    .update(JSON.stringify([config.graphqlBaseUrl, config.oauthTokenUrl, name]))
    .digest('hex');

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
