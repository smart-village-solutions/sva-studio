import { groupContent } from './iam-content-map.server.js';
import type { ContentMapQuery, ContentMapResult } from './iam-api-content-types.js';
import {
  compareStaticPageVersions,
  readIamStaticPageVariant,
  type IamContentListItem,
  type IamContentListQuery,
} from '@sva/core';
import { loadContentOwnerNames, withInstanceScopedDb } from '@sva/auth-runtime/server';

import type { MainserverContentType } from './iam-content-list-api.shared.js';
import {
  selectProjectionRows,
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

const buildProjectionReadVisibilitySql = (
  rules: readonly ProjectionReadVisibilityRule[],
  actorAccountId: string | undefined,
  params: unknown[]
): string => {
  const perTypeClauses = rules.flatMap((rule) => {
    const isStaticPage = rule.contentType === 'static-pages.page';
    const ownerSource = isStaticPage ? 'static_ownership' : 'projection';
    const allowClauses: string[] = [];
    const ownerClauses: string[] = [];
    if (rule.allowGlobal) allowClauses.push('TRUE');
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
        !isStaticPage && isMainserverContentType(rule.contentType)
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
  const stationIds = rows
    .filter(
      (row) => row.content_type === 'measurement-stations.station' && row.source_system === 'iam'
    )
    .map((row) => row.id);
  const stations = stationIds.length
    ? await (
        await import('./measurement-stations.server.js')
      ).readStationHealth(client, instanceId, stationIds)
    : undefined;
  const newsIds = rows
    .filter((row) => row.content_type === 'news.article')
    .map((row) => row.source_entity_id);
  const pushes = newsIds.length
    ? await (
        await import('@sva/sva-mainserver/server')
      ).readNewsPushStates(client, instanceId, newsIds)
    : undefined;
  return rows.map((row) => {
    const mapped = mapProjectionRow(row);
    const health =
      row.content_type === 'measurement-stations.station' ? stations?.get(row.id) : undefined;
    const supplement = health
      ? { measurementHealth: health }
      : row.content_type === 'news.article'
        ? pushes?.get(row.source_entity_id)
        : undefined;
    const item = supplement
      ? {
          ...mapped,
          payload: {
            ...(mapped.payload && typeof mapped.payload === 'object' ? mapped.payload : {}),
            ...supplement,
          },
        }
      : mapped;
    const ownerDisplayName =
      row.source_system === 'iam' || row.content_type === 'static-pages.page'
        ? names.get(row.id)
        : row.source_data_provider_name?.trim() ||
          (row.external_owner ? row.source_data_provider_id : undefined);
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
  fullyScopedTypes?: ReadonlySet<string>,
  mapQuery?: ContentMapQuery
): Promise<{
  readonly items: readonly IamContentListItem[];
  readonly total: number;
  readonly provisional: boolean;
  readonly map?: ContentMapResult;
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
  ${
    mapQuery
      ? `jsonb_build_object(
    'points', jsonb_path_query_array(projection.payload_json, 'lax $.addresses[*].geoLocation')
      || jsonb_path_query_array(projection.payload_json, 'lax $.location.geoLocation')
      || jsonb_path_query_array(projection.payload_json, 'lax $.locations[*].geoLocation'),
    'jobList', projection.payload_json -> 'jobList',
    'constructionSiteList', projection.payload_json -> 'constructionSiteList',
    'staticPageVariant', projection.payload_json -> 'staticPageVariant'
  ) AS payload_json`
      : 'projection.payload_json'
  },
  projection.status,
  projection.validation_state,
  projection.history_ref,
  projection.current_revision_ref,
  projection.last_audit_event_ref,
  projection.source_data_provider_id,
  coalesce(projection.source_data_provider_name, owner_reference.confirmed_provider_name) AS source_data_provider_name,
  owner_reference.external_owner,
  projection.credential_source,
  projection.credential_fingerprint,
  projection.authorization_mode,
  projection.source_system,
  projection.source_entity_type,
  projection.source_entity_id,
  owner_reference.content_id AS resolved_content_id
FROM iam.content_list_projection AS projection
LEFT JOIN LATERAL (
  SELECT reference.content_id::text AS content_id,
    CASE WHEN reference.confirmed_provider_id = projection.source_data_provider_id
      THEN reference.confirmed_provider_name END AS confirmed_provider_name,
    reference.confirmed_provider_id = projection.source_data_provider_id
      AND content.id IS NOT NULL AND content.owner_user_id IS NULL
      AND content.owner_organization_id IS NULL AS external_owner
  FROM iam.external_content_references AS reference
  LEFT JOIN iam.contents AS content ON content.instance_id = reference.instance_id
    AND content.id = reference.content_id AND content.content_type = projection.content_type
  WHERE projection.source_system = 'mainserver'
    AND reference.instance_id = projection.instance_id
    AND reference.source_system = 'mainserver'
    AND reference.source_entity_type = CASE WHEN projection.content_type = 'projects.project'
      THEN 'GenericItem' ELSE projection.content_type END
    AND reference.source_entity_id = projection.source_entity_id
    AND reference.reconciliation_status = 'bound'
  LIMIT 1
) AS owner_reference ON TRUE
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

      const selected = selectProjectionRows(result.rows, target);
      const deduplicated =
        query.type === 'static-pages.page' ? markLatestStaticPageVariants(selected) : selected;
      const filtered = matchesListPayload
        ? filterProjectedListRows(deduplicated, query, matchesListPayload)
        : { rows: deduplicated, provisional: false };
      if (mapQuery) {
        return {
          items: [],
          total: filtered.rows.length,
          provisional: filtered.provisional,
          map: groupContent(filtered.rows, mapQuery),
        };
      }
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
