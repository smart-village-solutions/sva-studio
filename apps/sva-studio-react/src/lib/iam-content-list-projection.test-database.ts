import {
  createSyncStateQueryHandlers,
  type TestSyncState,
} from './iam-content-list-projection.test-database-sync-state.js';
import type { TestProjectionRow } from './iam-content-list-projection.test-database-types.js';
import { deleteProjectionQueryResult } from './iam-content-list-projection.test-database-delete.js';
import { applyStatusAndSearchFilters } from './iam-content-list-projection.test-database-search.js';
type TestQueryResult = { rows: unknown[]; rowCount: number };
const readNullableString = (value: unknown): string | null =>
  typeof value === 'string' ? value : null;
const readPayloadJson = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
export const mapInsertedProjectionRow = (row: Record<string, unknown>): TestProjectionRow => ({
  id: String(row.id),
  instance_id: String(row.instance_id),
  projection_scope_key: readNullableString(row.projection_scope_key) ?? '',
  organization_id: readNullableString(row.organization_id),
  owner_subject_id: readNullableString(row.owner_subject_id),
  owner_user_id: readNullableString(row.owner_user_id),
  owner_organization_id: readNullableString(row.owner_organization_id),
  content_type: String(row.content_type),
  title: String(row.title),
  published_at: readNullableString(row.published_at),
  publish_from: readNullableString(row.publish_from),
  publish_until: readNullableString(row.publish_until),
  created_at: String(row.created_at),
  created_by: String(row.created_by),
  updated_at: String(row.updated_at),
  updated_by: String(row.updated_by),
  author_display_mode: row.author_display_mode === 'user' ? 'user' : 'organization',
  author_display_name: String(row.author_display_name),
  payload_json: readPayloadJson(row.payload_json),
  status: row.status as TestProjectionRow['status'],
  validation_state: row.validation_state as TestProjectionRow['validation_state'],
  history_ref: String(row.history_ref),
  current_revision_ref: readNullableString(row.current_revision_ref),
  last_audit_event_ref: readNullableString(row.last_audit_event_ref),
  source_data_provider_id: readNullableString(row.source_data_provider_id),
  source_data_provider_name: readNullableString(row.source_data_provider_name),
  credential_source:
    row.credential_source === 'organization' || row.credential_source === 'user'
      ? row.credential_source
      : null,
  credential_fingerprint: readNullableString(row.credential_fingerprint),
  authorization_mode:
    row.authorization_mode === 'exact' ? 'exact' : 'credential_visible_compatibility',
  source_system: 'mainserver',
  source_entity_type: String(row.source_entity_type),
  source_entity_id: String(row.source_entity_id),
});

export const fixture = {
  projectionRows: [] as TestProjectionRow[],
  staticPageOwners: new Map<string, { variantIds: readonly string[]; ownerUserId?: string; ownerOrganizationId?: string }>(),
  syncStates: new Map<string, TestSyncState>(),
  projectionInsertArgs: null as readonly unknown[] | null,
  projectionInsertSql: null as string | null,
  projectionDeleteSql: null as string | null,
  projectionInsertPayloadSizes: [] as number[],
  simulateConcurrentProjectionConflict: false,
  simulateLegacyProjectionSchemaMismatchOnce: false,
  simulateLegacySyncStateSchemaMismatchOnce: false,
  syncScopeKeyColumnAvailable: true,
  projectionScopeKeyColumnAvailable: true,
};

const buildScopeKey = (
  row: Pick<
    TestProjectionRow,
    | 'instance_id'
    | 'projection_scope_key'
    | 'source_system'
    | 'source_entity_type'
    | 'source_entity_id'
    | 'organization_id'
    | 'owner_subject_id'
    | 'owner_user_id'
    | 'owner_organization_id'
  >
): string =>
  [
    row.instance_id,
    row.source_system,
    row.source_entity_type,
    row.source_entity_id,
    ...(fixture.projectionScopeKeyColumnAvailable ? [row.projection_scope_key] : []),
  ].join('::');

const readStringArrayQueryValue = (
  values: readonly unknown[] | undefined,
  match: RegExpMatchArray
): readonly string[] => {
  const value = values?.[Number.parseInt(match[1] ?? '0', 10) - 1];
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : [];
};

const isMainserverCompatibilityVisible = (
  row: TestProjectionRow,
  allowsAllMainserverRows: boolean,
  allowsCredentialCompatibility: boolean
): boolean =>
  row.source_system === 'mainserver' &&
  (allowsAllMainserverRows ||
    (allowsCredentialCompatibility && row.authorization_mode !== 'exact'));

const hasAllowedOrganizationOwner = (
  row: TestProjectionRow,
  allowedOrganizationIds: readonly string[]
): boolean => {
  const effectiveOwnerOrganizationId = row.owner_organization_id;
  return (
    effectiveOwnerOrganizationId != null &&
    allowedOrganizationIds.includes(effectiveOwnerOrganizationId)
  );
};

const hasAllowedUserOwner = (
  row: TestProjectionRow,
  visibilityOwnerUserIds: readonly string[]
): boolean => row.owner_user_id != null && visibilityOwnerUserIds.includes(row.owner_user_id);

const isProjectionRowVisible = (
  row: TestProjectionRow,
  input: Readonly<{
    allowedOrganizationIds: readonly string[];
    visibilityOwnerUserIds: readonly string[];
    allowsCredentialCompatibility: boolean;
    allowsAllMainserverRows: boolean;
    requiresVerifiedMainserverOwner: boolean;
  }>
): boolean => {
  return (
    isMainserverCompatibilityVisible(
      row,
      input.allowsAllMainserverRows,
      input.allowsCredentialCompatibility
    ) ||
    ((!input.requiresVerifiedMainserverOwner ||
      row.source_system !== 'mainserver' ||
      row.authorization_mode === 'exact') &&
      (hasAllowedOrganizationOwner(row, input.allowedOrganizationIds) ||
        hasAllowedUserOwner(row, input.visibilityOwnerUserIds)))
  );
};

const applyProjectionFilters = (
  text: string,
  values: readonly unknown[] | undefined
): TestProjectionRow[] => {
  const scopedInstanceId = readNullableString(values?.[0]) ?? '';
  let rows = applyStatusAndSearchFilters(
    fixture.projectionRows.filter((row) => row.instance_id === scopedInstanceId),
    text,
    values
  );

  const contentTypeMatches = [...text.matchAll(/projection\.content_type = \$(\d+)/g)];
  if (contentTypeMatches.length > 0) {
    const contentTypes = new Set(
      contentTypeMatches
        .map((match) => values?.[Number.parseInt(match[1] ?? '0', 10) - 1])
        .filter((value): value is string => typeof value === 'string')
    );
    rows = rows.filter((row) => contentTypes.has(row.content_type));
  }

  const payloadFilterMatches = text.matchAll(
    /(LOWER\()?BTRIM\(projection\.payload_json ->> \$(\d+)::text\)\)?\s*=\s*\$(\d+)/g
  );
  for (const [, caseInsensitive, keyIndex, valueIndex] of payloadFilterMatches) {
    const key = readNullableString(values?.[Number(keyIndex) - 1]) ?? '';
    const expected = readNullableString(values?.[Number(valueIndex) - 1]);
    const normalize = (value: string | null | undefined) =>
      caseInsensitive ? value?.trim().toLowerCase() : value?.trim();
    rows = rows.filter((row) => normalize(readNullableString(row.payload_json[key])) === expected);
  }
  const categoryMatch = text.match(/'mainserverCategoryIds'\) \? \$(\d+)/);
  if (categoryMatch) {
    const categoryId = readNullableString(values?.[Number(categoryMatch[1]) - 1]);
    rows = rows.filter(
      (row) =>
        row.source_system === 'mainserver' &&
        Array.isArray(row.payload_json.mainserverCategoryIds) &&
        row.payload_json.mainserverCategoryIds.includes(categoryId)
    );
  }
  const mainserverSourceGuardIndex = text.indexOf("projection.source_system <> 'mainserver'");
  if (text.includes('AS static_ownership')) {
    rows = rows.map((row) => {
      if (row.content_type !== 'static-pages.page') return row;
      const owner = fixture.staticPageOwners.get(String(row.payload_json.staticPageOwnershipSourceId));
      const confirmed = owner?.variantIds.includes(row.id) ? owner : undefined;
      return {
        ...row,
        owner_user_id: confirmed?.ownerUserId ?? null,
        owner_organization_id: confirmed?.ownerOrganizationId ?? null,
      };
    });
  }
  const ownerOrgMatches = [
    ...text.matchAll(/(?:projection|static_ownership)\.owner_organization_id::text = ANY\(\$(\d+)::text\[\]\)/g),
  ];
  const allowedOrganizationIds = ownerOrgMatches.flatMap((match) =>
    readStringArrayQueryValue(values, match)
  );
  const visibilityOwnerUserIds = [...text.matchAll(/(?:projection|static_ownership)\.owner_user_id::text = \$(\d+)/g)]
    .filter((match) => match.index < mainserverSourceGuardIndex || mainserverSourceGuardIndex < 0)
    .map((match) => values?.[Number.parseInt(match[1] ?? '0', 10) - 1])
    .filter((value): value is string => typeof value === 'string');
  const allowsCredentialCompatibility = text.includes(
    "projection.authorization_mode = 'credential_visible_compatibility'"
  );
  const allowsAllMainserverRows = text.includes("(projection.source_system = 'mainserver')");
  const requiresVerifiedMainserverOwner = text.includes("projection.authorization_mode = 'exact'");

  if (allowedOrganizationIds.length > 0 || visibilityOwnerUserIds.length > 0) {
    rows = rows.filter((row) =>
      isProjectionRowVisible(row, {
        allowedOrganizationIds,
        visibilityOwnerUserIds,
        allowsCredentialCompatibility,
        allowsAllMainserverRows,
        requiresVerifiedMainserverOwner,
      })
    );
  }

  const projectionScopeMatches = [
    ...text.matchAll(/projection\.projection_scope_key = ANY\(\$(\d+)::text\[\]\)/g),
  ];
  if (projectionScopeMatches.length > 0) {
    const allowedScopeKeys = new Set(
      projectionScopeMatches.flatMap((match) => readStringArrayQueryValue(values, match))
    );
    rows = rows.filter(
      (row) =>
        row.source_system !== 'mainserver' || allowedScopeKeys.has(row.projection_scope_key ?? '')
    );
  }

  return rows;
};

const schemaQueryResult = (text: string): TestQueryResult | null => {
  if (!text.includes('FROM information_schema.columns')) {
    return null;
  }
  const row = text.includes("column_name = 'projection_scope_key'")
    ? { has_projection_scope_key: fixture.projectionScopeKeyColumnAvailable }
    : { has_sync_scope_key: fixture.syncScopeKeyColumnAvailable };
  return { rows: [row], rowCount: 1 };
};

const distinctContentTypesQueryResult = (
  text: string,
  values: readonly unknown[] | undefined
): TestQueryResult | null => {
  if (!text.includes('SELECT DISTINCT projection.content_type')) {
    return null;
  }
  const instanceId = String(queryValue(values, 0));
  const rows = [
    ...new Set(
      fixture.projectionRows
        .filter((row) => row.instance_id === instanceId)
        .map((row) => row.content_type)
    ),
  ]
    .sort((left, right) => left.localeCompare(right))
    .map((content_type) => ({ content_type }));
  return { rows, rowCount: rows.length };
};

const queryValue = (
  values: readonly unknown[] | undefined,
  index: number,
  fallback: unknown = ''
): unknown => values?.[index] ?? fallback;

const scopedCountQueryResult = (
  text: string,
  values: readonly unknown[] | undefined
): TestQueryResult | null => {
  if (
    !text.includes('FROM iam.content_list_projection') ||
    !text.includes("source_system = 'mainserver'") ||
    !text.includes('COUNT(*)::int AS total')
  ) {
    return null;
  }
  const instanceId = String(queryValue(values, 0));
  const contentType = String(queryValue(values, 1));
  const projectionScopeKey = fixture.projectionScopeKeyColumnAvailable
    ? String(queryValue(values, 2))
    : null;
  const total = fixture.projectionRows.filter(
    (row) =>
      row.instance_id === instanceId &&
      row.source_system === 'mainserver' &&
      row.content_type === contentType &&
      (!fixture.projectionScopeKeyColumnAvailable ||
        row.projection_scope_key === projectionScopeKey)
  ).length;
  return { rows: [{ total }], rowCount: 1 };
};

const throwLegacyProjectionConflict = (): never => {
  fixture.simulateLegacyProjectionSchemaMismatchOnce = false;
  const error = new Error(
    'duplicate key value violates unique constraint "content_list_projection_scope_key"'
  ) as Error & { code?: string; constraint?: string };
  error.code = '23505';
  error.constraint = 'content_list_projection_scope_key';
  throw error;
};

const insertMappedProjectionRows = (text: string, rows: TestProjectionRow[]): void => {
  if (fixture.simulateConcurrentProjectionConflict && rows.length > 0) {
    fixture.projectionRows.push({ ...rows[0], id: 'concurrent-row' });
    fixture.simulateConcurrentProjectionConflict = false;
  }
  const indexByScopeKey = new Map(
    fixture.projectionRows.map((row, index) => [buildScopeKey(row), index])
  );
  for (const row of rows) {
    const key = buildScopeKey(row);
    const existingIndex = indexByScopeKey.get(key);
    if (existingIndex === undefined) {
      indexByScopeKey.set(key, fixture.projectionRows.length);
      fixture.projectionRows.push(row);
    } else if (text.includes('ON CONFLICT ON CONSTRAINT content_list_projection_scope_key')) {
      fixture.projectionRows[existingIndex] = row;
    } else {
      throwLegacyProjectionConflict();
    }
  }
};

const insertProjectionQueryResult = (
  text: string,
  values: readonly unknown[] | undefined
): TestQueryResult | null => {
  if (!text.includes('INSERT INTO iam.content_list_projection')) {
    return null;
  }
  if (
    fixture.simulateLegacyProjectionSchemaMismatchOnce &&
    !text.includes('ON CONFLICT ON CONSTRAINT content_list_projection_scope_key') &&
    fixture.projectionScopeKeyColumnAvailable
  ) {
    throwLegacyProjectionConflict();
  }
  fixture.projectionInsertArgs = values ?? null;
  fixture.projectionInsertSql = text;
  const rawRows = JSON.parse(String(queryValue(values, 0, '[]'))) as Array<Record<string, unknown>>;
  fixture.projectionInsertPayloadSizes.push(rawRows.length);
  const rows = rawRows.map(mapInsertedProjectionRow);
  insertMappedProjectionRows(text, rows);
  return { rows: [], rowCount: rows.length };
};

const listQueryResult = (
  text: string,
  values: readonly unknown[] | undefined
): TestQueryResult | null => {
  if (text.includes('SELECT COUNT(*)::int AS total')) {
    const rows = applyProjectionFilters(text, values);
    return { rows: [{ total: rows.length }], rowCount: 1 };
  }
  if (text.includes('FROM iam.content_list_projection AS projection')) {
    const rows = applyProjectionFilters(text, values);
    return { rows, rowCount: rows.length };
  }
  return null;
};

export const createProjectionDatabaseQuery =
  () =>
  async <TRow>(text: string, values?: readonly unknown[]) => {
    const syncStateHandlers = createSyncStateQueryHandlers(fixture, queryValue);
    const handlers = [
      schemaQueryResult,
      syncStateHandlers.read,
      distinctContentTypesQueryResult,
      syncStateHandlers.insert,
      syncStateHandlers.update,
      scopedCountQueryResult,
      (text: string, values: readonly unknown[] | undefined) =>
        deleteProjectionQueryResult(fixture, text, values, queryValue),
      insertProjectionQueryResult,
      listQueryResult,
    ];
    for (const handler of handlers) {
      const result = handler(text, values);
      if (result) {
        return result as { rows: TRow[]; rowCount: number };
      }
    }
    return { rows: [] as TRow[], rowCount: 0 };
  };
