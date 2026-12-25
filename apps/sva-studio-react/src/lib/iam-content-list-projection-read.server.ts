import {
  compareStaticPageVersions,
  readIamStaticPageVariant,
  type IamContentListItem,
  type IamContentListQuery,
} from '@sva/core';
import {
  loadContentOwnerNames,
  readMainserverScopeResolverMode,
  withInstanceScopedDb,
} from '@sva/auth-runtime/server';

import {
  EMPTY_VISIBLE_TYPE_SENTINEL,
  type MainserverContentType,
} from './iam-content-list-api.shared.js';
import {
  buildProjectionDeduplicationKey,
  comparePreferredProjectionRows,
  compareProjectionRows,
  mapProjectionRow,
  sortLanguageOrderedProjectionRows,
  type ContentProjectionSyncTarget,
  type ProjectionRow,
} from './iam-content-list-projection-model.server.js';
import {
  buildMainserverReadScopeKeys,
  loadProjectionTableSchemaMode,
  withProjectionSchemaModeRetry,
} from './iam-content-list-projection-repository.server.js';
import type { ProjectionReadVisibilityRule } from './iam-content-list-visibility.js';
import {
  getMainserverContentBinding,
  isMainserverContentType,
  usesMainserverLanguageOrder,
  type MainserverContentBinding,
} from './mainserver-content-bindings.js';

/** Translates the payload filters the queried content type declares into SQL conditions. */
const appendPayloadFilterConditions = (
  query: IamContentListQuery,
  conditions: string[],
  params: unknown[]
): void => {
  const filters = query.type ? getMainserverContentBinding(query.type)?.payloadFilters : undefined;
  for (const filter of filters ?? []) {
    const value = query[filter.param];
    if (!value) continue;
    params.push(filter.payloadKey);
    // Compares trimmed values, as the search param normalizer trims them too.
    const field = `BTRIM(projection.payload_json ->> $${params.length}::text)`;
    if (filter.format === 'lowercase') {
      params.push(value.trim().toLowerCase());
      conditions.push(`LOWER(${field}) = $${params.length}`);
    } else {
      params.push(value.trim());
      conditions.push(`${field} = $${params.length}`);
    }
  }
};

const filterProjectedListRows = (
  rows: ProjectionRow[],
  query: IamContentListQuery,
  matchesListPayload: NonNullable<MainserverContentBinding['matchesListPayload']>
): { rows: ProjectionRow[]; provisional: boolean } => {
  const search = query.q?.trim().toLocaleLowerCase('de');
  const titleMatches = search
    ? rows.filter((row) =>
        (readIamStaticPageVariant(row.payload_json)?.name ?? row.title)
          .toLocaleLowerCase('de')
          .includes(search)
      )
    : rows;
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  let provisional = false;
  const matches = titleMatches.filter((row) => {
    const match = matchesListPayload(row.payload_json, query, today);
    if (match === undefined) provisional = true;
    return match === true;
  });
  return { rows: matches, provisional };
};

export const resolveEffectiveTypes = (
  query: IamContentListQuery
): readonly string[] | undefined => {
  const visibleTypes = query.visibleTypes?.filter(
    (value) => value.trim().length > 0 && value !== EMPTY_VISIBLE_TYPE_SENTINEL
  );
  if (query.type && visibleTypes !== undefined) {
    return visibleTypes.includes(query.type) ? [query.type] : [];
  }
  return query.type ? [query.type] : visibleTypes;
};

export const loadProjectedContentTypes = async (instanceId: string): Promise<readonly string[]> =>
  withInstanceScopedDb(instanceId, async (client) => {
    const result = await client.query<{ content_type: string }>(
      `
SELECT DISTINCT projection.content_type
FROM iam.content_list_projection AS projection
WHERE projection.instance_id = $1
ORDER BY projection.content_type ASC;
      `,
      [instanceId]
    );
    return result.rows
      .map((row) => row.content_type.trim())
      .filter((contentType) => contentType.length > 0);
  });

const buildProjectionReadVisibilitySql = (
  rules: readonly ProjectionReadVisibilityRule[],
  actorAccountId: string | undefined,
  params: unknown[]
): string => {
  const enforceExactScopes = readMainserverScopeResolverMode() === 'automatic';
  const perTypeClauses = rules.flatMap((rule) => {
    const isStaticPage = rule.contentType === 'static-pages.page';
    const ownerSource = isStaticPage ? 'static_ownership' : 'projection';
    const allowClauses: string[] = [];
    const ownerClauses: string[] = [];
    if (rule.allowGlobal) allowClauses.push('TRUE');
    // Static pages have a separate, credential-scoped collection authorization contract.
    if (
      rule.allowCredentialCompatibility &&
      (!enforceExactScopes || rule.contentType === 'static-pages.page')
    ) {
      allowClauses.push(
        enforceExactScopes
          ? `(projection.source_system = 'mainserver' AND projection.authorization_mode = 'credential_visible_compatibility')`
          : `(projection.source_system = 'mainserver')`
      );
    }
    if (rule.allowOrganizationIds.length > 0) {
      params.push([...rule.allowOrganizationIds]);
      ownerClauses.push(
        `${ownerSource}.owner_organization_id::text = ANY($${params.length}::text[])`
      );
    }
    if (rule.allowOwn && actorAccountId) {
      params.push(actorAccountId);
      ownerClauses.push(`${ownerSource}.owner_user_id::text = $${params.length}`);
    }
    if (ownerClauses.length > 0) {
      const ownerCondition = ownerClauses.join(' OR ');
      allowClauses.push(
        !isStaticPage &&
          ((enforceExactScopes && isMainserverContentType(rule.contentType)) ||
            getMainserverContentBinding(rule.contentType)?.exactProjectionOwnership)
          ? `(projection.authorization_mode = 'exact' AND (${ownerCondition}))`
          : `(${ownerCondition})`
      );
    }
    if (allowClauses.length === 0) return [];

    params.push(rule.contentType);
    const sourceCondition = isStaticPage ? " AND projection.source_system = 'mainserver'" : '';
    return [
      `(projection.content_type = $${params.length}${sourceCondition} AND (${allowClauses.join(' OR ')}))`,
    ];
  });
  return perTypeClauses.length > 0 ? `(${perTypeClauses.join(' OR ')})` : 'FALSE';
};

const markLatestStaticPageVariants = (rows: ProjectionRow[]): ProjectionRow[] => {
  const latest = new Map<string, { id: string; version: string | null }>();
  const variants = rows.map((row) => ({
    row,
    variant: readIamStaticPageVariant(row.payload_json),
  }));
  for (const { row, variant } of variants) {
    if (!variant) continue;
    const candidate = { id: row.id, version: variant.version };
    const previous = latest.get(variant.name);
    if (!previous || compareStaticPageVersions(candidate, previous) < 0) {
      latest.set(variant.name, candidate);
    }
  }
  return variants.map(({ row, variant }) =>
    variant && latest.get(variant.name)?.id === row.id
      ? {
          ...row,
          payload_json: {
            ...(row.payload_json as Record<string, import('@sva/core').ContentJsonValue>),
            staticPageVariant: { ...variant, latest: true },
          },
        }
      : row
  );
};

const mapProjectionPageWithOwners = async (
  client: Parameters<typeof loadContentOwnerNames>[0],
  instanceId: string,
  rows: readonly ProjectionRow[]
): Promise<readonly IamContentListItem[]> => {
  const contentOwners: Parameters<typeof loadContentOwnerNames>[2][number][] = [];
  const staticPageVariants: { id: string; sourceId: string }[] = [];
  for (const row of rows) {
    if (row.source_system === 'iam') {
      contentOwners.push({
        id: row.id,
        ownerUserId: row.owner_user_id,
        ownerOrganizationId: row.owner_organization_id,
      });
    } else if (row.content_type === 'static-pages.page' && row.source_entity_id) {
      const payload = row.payload_json;
      if (
        payload &&
        typeof payload === 'object' &&
        'staticPageOwnershipSourceId' in payload &&
        typeof payload.staticPageOwnershipSourceId === 'string'
      ) {
        staticPageVariants.push({
          id: row.source_entity_id,
          sourceId: payload.staticPageOwnershipSourceId,
        });
      }
    }
  }
  const names = await loadContentOwnerNames(client, instanceId, contentOwners, staticPageVariants);
  return rows.map((row) => {
    const item = mapProjectionRow(row);
    const ownerDisplayName =
      row.source_system === 'iam' || row.content_type === 'static-pages.page'
        ? names.get(row.id)
        : row.source_data_provider_name?.trim();
    return ownerDisplayName ? { ...item, ownerDisplayName } : item;
  });
};

export const loadProjectionPage = async (
  instanceId: string,
  query: IamContentListQuery,
  rules: readonly ProjectionReadVisibilityRule[],
  actorAccountId: string | undefined,
  activeOrganizationId: string | undefined,
  selection?: 'all',
  fullyScopedTypes?: ReadonlySet<string>
): Promise<{
  readonly items: readonly IamContentListItem[];
  readonly total: number;
  readonly provisional: boolean;
}> =>
  withInstanceScopedDb(instanceId, async (client) => {
    const target = {
      instanceId,
      keycloakSubject: '',
      ...(actorAccountId ? { actorAccountId } : {}),
      contentType: 'news.article' as MainserverContentType,
      ...(activeOrganizationId ? { organizationId: activeOrganizationId } : {}),
    } satisfies ContentProjectionSyncTarget;

    return withProjectionSchemaModeRetry(target, 'table', async () => {
      const conditions = ['projection.instance_id = $1'];
      const params: unknown[] = [instanceId];
      const matchesListPayload = query.type
        ? getMainserverContentBinding(query.type)?.matchesListPayload
        : undefined;
      conditions.push(buildProjectionReadVisibilitySql(rules, actorAccountId, params));
      if (query.status) {
        params.push(query.status);
        conditions.push(`projection.status = $${params.length}`);
      }
      appendPayloadFilterConditions(query, conditions, params);
      if (query.categoryId) {
        params.push(query.categoryId);
        conditions.push(`(
          projection.source_system = 'mainserver'
          AND jsonb_typeof(projection.payload_json -> 'mainserverCategoryIds') = 'array'
          AND (projection.payload_json -> 'mainserverCategoryIds') ? $${params.length}::text
        )`);
      }
      if (!matchesListPayload && query.q && query.q.trim().length > 0) {
        params.push(`%${query.q.trim().toLowerCase()}%`);
        const searchParam = `$${params.length}`;
        conditions.push(`(
          LOWER(projection.title) LIKE ${searchParam}
          OR LOWER(projection.content_type) LIKE ${searchParam}
          OR LOWER(projection.author_display_name) LIKE ${searchParam}
          OR LOWER(projection.payload_json::text) LIKE ${searchParam}
        )`);
      }
      if ((await loadProjectionTableSchemaMode(client, instanceId)) === 'scoped') {
        const mainserverScopeKeys = buildMainserverReadScopeKeys({
          instanceId,
          contentTypes: rules.map((rule) => rule.contentType),
          actorAccountId,
          activeOrganizationId,
          fullyScopedTypes,
        });
        params.push([...mainserverScopeKeys]);
        conditions.push(`(
          projection.source_system <> 'mainserver'
          OR projection.projection_scope_key = ANY($${params.length}::text[])
        )`);
      } else {
        conditions.push(`projection.content_type <> 'static-pages.page'`);
      }

      const result = await client.query<ProjectionRow>(
        `
SELECT
  projection.id,
  projection.instance_id,
  projection.organization_id::text,
  CASE WHEN projection.content_type = 'static-pages.page'
    THEN static_ownership.owner_user_id ELSE projection.owner_user_id END::text AS owner_user_id,
  CASE WHEN projection.content_type = 'static-pages.page'
    THEN static_ownership.owner_organization_id ELSE projection.owner_organization_id END::text AS owner_organization_id,
  projection.content_type,
  projection.title,
  projection.published_at::text,
  projection.publish_from::text,
  projection.publish_until::text,
  projection.created_at::text,
  projection.created_by,
  projection.updated_at::text,
  projection.updated_by,
  projection.author_display_mode,
  projection.author_display_name,
  projection.payload_json,
  projection.status,
  projection.validation_state,
  projection.history_ref,
  projection.current_revision_ref,
  projection.last_audit_event_ref,
  projection.source_data_provider_id,
  projection.source_data_provider_name,
  projection.credential_source,
  projection.credential_fingerprint,
  projection.authorization_mode,
  projection.source_system,
  projection.source_entity_type,
  projection.source_entity_id,
  project_reference.content_id AS resolved_content_id
FROM iam.content_list_projection AS projection
LEFT JOIN LATERAL (
  SELECT reference.content_id::text AS content_id
  FROM iam.external_content_references AS reference
  WHERE projection.content_type = 'projects.project'
    AND reference.instance_id = projection.instance_id
    AND reference.source_system = 'mainserver'
    AND reference.source_entity_type = 'GenericItem'
    AND reference.source_entity_id = projection.source_entity_id
    AND reference.reconciliation_status = 'bound'
  LIMIT 1
) AS project_reference ON TRUE
LEFT JOIN LATERAL (
  SELECT content.owner_user_id, content.owner_organization_id
  FROM iam.external_content_references AS reference
  JOIN iam.contents AS content ON content.instance_id = reference.instance_id
    AND content.id = reference.content_id
    AND content.content_type = 'static-pages.page'
    AND jsonb_typeof(content.payload_json -> 'variantIds') = 'array'
    AND (content.payload_json -> 'variantIds') ? projection.source_entity_id
  WHERE projection.content_type = 'static-pages.page'
    AND projection.source_system = 'mainserver'
    AND reference.instance_id = projection.instance_id
    AND reference.source_system = 'mainserver'
    AND reference.source_entity_type = 'StaticContentPage'
    AND reference.source_entity_id = projection.payload_json ->> 'staticPageOwnershipSourceId'
    AND reference.reconciliation_status = 'bound'
) AS static_ownership ON TRUE
WHERE ${conditions.join('\n  AND ')};
        `,
        params
      );

      const dedupedRows = new Map<string, ProjectionRow>();
      for (const row of result.rows) {
        const deduplicationKey = buildProjectionDeduplicationKey(row);
        const existingRow = dedupedRows.get(deduplicationKey);
        if (!existingRow || comparePreferredProjectionRows(row, existingRow) < 0) {
          dedupedRows.set(deduplicationKey, row);
        }
      }
      const deduplicated =
        query.type === 'static-pages.page'
          ? markLatestStaticPageVariants([...dedupedRows.values()])
          : [...dedupedRows.values()];
      const filtered = matchesListPayload
        ? filterProjectedListRows(deduplicated, query, matchesListPayload)
        : { rows: deduplicated, provisional: false };
      const filteredRows =
        !query.sortBy && usesMainserverLanguageOrder(query.type)
          ? sortLanguageOrderedProjectionRows(filtered.rows)
          : filtered.rows.sort((left, right) =>
              compareProjectionRows(left, right, query.sortBy, query.sortDirection)
            );
      const offset = Math.max(0, (query.page - 1) * query.pageSize);
      return {
        items:
          selection === 'all'
            ? filteredRows.map(mapProjectionRow)
            : await mapProjectionPageWithOwners(
                client,
                instanceId,
                filteredRows.slice(offset, offset + query.pageSize)
              ),
        total: filteredRows.length,
        provisional: filtered.provisional,
      };
    });
  });
