import type {
  IamContentDetail,
  IamContentHistoryEntry,
  IamContentListItem,
  IamContentListSortField,
} from '@sva/core';
import {
  loadOrganizationById,
  resolveUserDetail,
  resolveUserDisplayName,
  revealField,
} from '@sva/iam-admin';
import type { QueryClient } from '../db.js';
import { withInstanceScopedDb } from '../iam-account-management/shared.js';
import { resolveContentItemOwnerPrincipal } from './repository-ownership.js';
import { loadCurrentContentRow } from './repository-shared.js';
import { mapContentHistoryItem, mapContentListItem } from './repository-mappers.js';
import {
  CONTENT_SELECT,
  type ContentHistoryRow,
  type ContentRow,
  type LoadContentListAuthorizationInput,
  type LoadContentListItemsInput,
} from './repository-types.js';

const listSortColumnByField = {
  title: `LOWER(REGEXP_REPLACE(content.title COLLATE "unicode", '^[^[:alnum:]]+', '')) COLLATE "C"`,
  createdAt: 'content.created_at',
  updatedAt: 'content.updated_at',
  publishedAt: 'content.published_at',
} as const satisfies Record<IamContentListSortField, string>;

const buildBaseListQuery = (
  instanceId: string,
  input: LoadContentListItemsInput
): { readonly params: unknown[]; readonly whereClause: string; readonly orderByClause: string } => {
  const conditions = ['content.instance_id = $1'];
  const params: unknown[] = [instanceId];

  if (input.visibleTypes && input.visibleTypes.length > 0) {
    params.push(input.visibleTypes);
    conditions.push(`content.content_type = ANY($${params.length}::text[])`);
  }

  if (input.type) {
    params.push(input.type);
    conditions.push(`content.content_type = $${params.length}`);
  }

  if (input.status) {
    params.push(input.status);
    conditions.push(`content.status = $${params.length}`);
  }

  if (input.q && input.q.trim().length > 0) {
    params.push(`%${input.q.trim().toLowerCase()}%`);
    const searchParam = `$${params.length}`;
    conditions.push(
      `(LOWER(content.title) LIKE ${searchParam} OR LOWER(content.content_type) LIKE ${searchParam} OR LOWER(content.author_display_name) LIKE ${searchParam} OR LOWER(content.payload_json::text) LIKE ${searchParam})`
    );
  }

  const sortColumn = listSortColumnByField[input.sortBy ?? 'updatedAt'];
  const sortDirection = input.sortDirection === 'asc' ? 'ASC' : 'DESC';

  return {
    whereClause: `WHERE ${conditions.join('\n  AND ')}`,
    orderByClause: `ORDER BY (${sortColumn} IS NULL) ASC, ${sortColumn} ${sortDirection}, content.id ASC`,
    params,
  };
};

const appendAuthorizationScopeCondition = (
  conditions: string[],
  params: unknown[],
  authorization: LoadContentListAuthorizationInput
) => {
  if (authorization.allowGlobal) {
    return;
  }

  const allowClauses: string[] = [];

  if (authorization.allowedOrganizationIds.length > 0) {
    params.push(authorization.allowedOrganizationIds);
    allowClauses.push(`content.owner_organization_id = ANY($${params.length}::uuid[])`);
  }

  if (authorization.allowOwn && authorization.actorAccountId) {
    params.push(authorization.actorAccountId);
    allowClauses.push(`content.owner_user_id = $${params.length}::uuid`);
  }

  if (allowClauses.length > 0) {
    conditions.push(`(${allowClauses.join(' OR ')})`);
    return;
  }

  conditions.push('FALSE');
};

export const loadContentListScopes = async (
  instanceId: string,
  input: LoadContentListItemsInput
): Promise<readonly (string | null)[]> =>
  withInstanceScopedDb(instanceId, async (client) => {
    const query = buildBaseListQuery(instanceId, input);
    const result = await client.query<{ organization_id: string | null }>(
      `
SELECT DISTINCT content.organization_id::text AS organization_id
FROM iam.contents content
${query.whereClause}
ORDER BY organization_id ASC NULLS FIRST;
      `,
      query.params
    );
    return result.rows.map((row) => row.organization_id);
  });

export const loadContentListItems = async (
  instanceId: string,
  input: LoadContentListItemsInput,
  authorization: LoadContentListAuthorizationInput
): Promise<{ readonly items: readonly IamContentListItem[]; readonly total: number }> =>
  withInstanceScopedDb(instanceId, async (client) => {
    const query = buildBaseListQuery(instanceId, input);
    const conditions = [query.whereClause.replace(/^WHERE\s+/u, '')];
    const params = [...query.params];
    appendAuthorizationScopeCondition(conditions, params, authorization);
    const whereClause = `WHERE ${conditions.join('\n  AND ')}`;

    const countResult = await client.query<{ total: string | number }>(
      `
SELECT COUNT(*)::int AS total
FROM iam.contents content
${whereClause};
      `,
      [...params]
    );
    const total = Number(countResult.rows[0]?.total ?? 0);

    params.push(input.pageSize);
    const limitParam = `$${params.length}`;
    params.push(Math.max(0, (input.page - 1) * input.pageSize));
    const offsetParam = `$${params.length}`;

    const result = await client.query<ContentRow>(
      `
${CONTENT_SELECT}
${whereClause}
${query.orderByClause}
LIMIT ${limitParam}
OFFSET ${offsetParam};
      `,
      params
    );

    return {
      items: result.rows.map(mapContentListItem),
      total,
    };
  });

export const loadContentById = async (
  instanceId: string,
  contentId: string
): Promise<IamContentListItem | undefined> =>
  loadContentRowById(instanceId, contentId).then((row) =>
    row ? mapContentListItem(row) : undefined
  );

export const loadContentRowById = async (
  instanceId: string,
  contentId: string
): Promise<ContentRow | undefined> =>
  withInstanceScopedDb(instanceId, async (client) => {
    return loadCurrentContentRow(client, instanceId, contentId);
  });

export const loadContentHistory = async (
  instanceId: string,
  contentId: string
): Promise<readonly IamContentHistoryEntry[]> =>
  withInstanceScopedDb(instanceId, async (client) => {
    const result = await client.query<ContentHistoryRow>(
      `
SELECT
  history.id,
  history.content_id,
  history.action,
  history.actor_display_name,
  history.changed_fields,
  history.previous_status,
  history.next_status,
  history.created_at::text,
  history.summary,
  history.origin,
  history.coverage
FROM iam.content_history history
WHERE history.instance_id = $1
  AND history.content_id = $2::uuid
ORDER BY history.created_at DESC, history.id DESC;
      `,
      [instanceId, contentId]
    );
    return result.rows.map(mapContentHistoryItem);
  });

type ContentOwnerNameRow = {
  item_id: string;
  organization_name: string | null;
  keycloak_subject: string | null;
  display_name_ciphertext: string | null;
  first_name_ciphertext: string | null;
  last_name_ciphertext: string | null;
};

const resolveContentOwnerName = (row: ContentOwnerNameRow): string | undefined => {
  if (row.organization_name) return row.organization_name.trim() || undefined;
  if (!row.keycloak_subject) return undefined;
  return (
    resolveUserDisplayName({
      decryptedDisplayName: revealField(
        row.display_name_ciphertext,
        `iam.accounts.display_name:${row.keycloak_subject}`
      ),
      firstName: revealField(
        row.first_name_ciphertext,
        `iam.accounts.first_name:${row.keycloak_subject}`
      ),
      lastName: revealField(
        row.last_name_ciphertext,
        `iam.accounts.last_name:${row.keycloak_subject}`
      ),
      keycloakSubject: '',
    }).trim() || undefined
  );
};

/** Resolves names only for rows already selected by the authorized content list. */
export const loadContentOwnerNames = async (
  client: QueryClient,
  instanceId: string,
  contentOwners: readonly {
    readonly id: string;
    readonly ownerUserId: string | null;
    readonly ownerOrganizationId: string | null;
  }[],
  staticPageVariants: readonly { readonly id: string; readonly sourceId: string }[]
): Promise<ReadonlyMap<string, string>> => {
  if (contentOwners.length === 0 && staticPageVariants.length === 0) return new Map();
  const result = await client.query<ContentOwnerNameRow>(
    `WITH visible_contents AS (
       SELECT visible.id AS item_id,
              visible."ownerOrganizationId" AS owner_organization_id,
              visible."ownerUserId" AS owner_user_id
       FROM jsonb_to_recordset($2::jsonb) AS visible(id text, "ownerOrganizationId" uuid, "ownerUserId" uuid)
       UNION ALL
       SELECT variant.id, content.owner_organization_id, content.owner_user_id
       FROM jsonb_to_recordset($3::jsonb) AS variant(id text, "sourceId" text)
       JOIN iam.external_content_references AS reference
         ON reference.instance_id = $1
        AND reference.source_system = 'mainserver'
        AND reference.source_entity_type = 'StaticContentPage'
        AND reference.source_entity_id = variant."sourceId"
        AND reference.reconciliation_status = 'bound'
       JOIN iam.contents AS content
         ON content.instance_id = reference.instance_id
        AND content.id = reference.content_id
        AND content.content_type = 'static-pages.page'
        AND (content.payload_json -> 'variantIds') ? variant.id
     )
     SELECT content.item_id, organization.display_name AS organization_name,
            account.keycloak_subject, account.display_name_ciphertext,
            account.first_name_ciphertext, account.last_name_ciphertext
     FROM visible_contents AS content
     LEFT JOIN iam.organizations AS organization
       ON organization.instance_id = $1 AND organization.id = content.owner_organization_id
     LEFT JOIN iam.accounts AS account
       ON account.instance_id = $1 AND account.id = content.owner_user_id
      AND content.owner_organization_id IS NULL;`,
    [instanceId, JSON.stringify(contentOwners), JSON.stringify(staticPageVariants)]
  );
  const names = new Map<string, string>();
  for (const row of result.rows) {
    const name = resolveContentOwnerName(row);
    if (name) names.set(row.item_id, name);
  }
  return names;
};

export const loadContentDetail = async (
  instanceId: string,
  contentId: string
): Promise<IamContentDetail | undefined> => {
  const item = await loadContentById(instanceId, contentId);
  if (!item) {
    return undefined;
  }

  const history = await loadContentHistory(instanceId, contentId);
  const owner = resolveContentItemOwnerPrincipal(item);
  let ownerDisplayName: string | undefined;
  if (owner?.type === 'account') {
    ownerDisplayName = (
      await withInstanceScopedDb(instanceId, (client) =>
        resolveUserDetail(client, { instanceId, userId: owner.id })
      )
    )?.displayName;
  } else if (owner?.type === 'organization') {
    ownerDisplayName = (
      await withInstanceScopedDb(instanceId, (client) =>
        loadOrganizationById(client, { instanceId, organizationId: owner.id })
      )
    )?.display_name;
  }
  return { ...item, history, ...(ownerDisplayName ? { ownerDisplayName } : {}) };
};
