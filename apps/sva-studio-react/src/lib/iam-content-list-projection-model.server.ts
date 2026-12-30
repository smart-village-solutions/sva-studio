import type { IamContentListItem, IamContentListQuery } from '@sva/core';

import type { MainserverContentType } from './iam-content-list-api.shared.js';

type ProjectionOwnership = Readonly<{
  organization_id: string | null;
  owner_user_id: string | null;
  owner_organization_id: string | null;
}>;

export type ProjectionRow = ProjectionOwnership & {
  id: string;
  instance_id: string;
  projection_scope_key: string;
  content_type: string;
  title: string;
  published_at: string | null;
  publish_from: string | null;
  publish_until: string | null;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  author_display_mode: IamContentListItem['authorDisplayMode'];
  author_display_name: string;
  payload_json: IamContentListItem['payload'];
  status: IamContentListItem['status'];
  validation_state: IamContentListItem['validationState'];
  history_ref: string;
  current_revision_ref: string | null;
  last_audit_event_ref: string | null;
  source_data_provider_id: string | null;
  external_owner?: boolean;
  source_data_provider_name: string | null;
  credential_source: IamContentListItem['credentialSource'] | null;
  credential_fingerprint: string | null;
  authorization_mode: IamContentListItem['authorizationMode'] | null;
  source_system: 'iam' | 'mainserver';
  source_entity_type: string;
  source_entity_id: string;
  resolved_content_id?: string | null;
};

export type ProjectionSyncStateRow = {
  sync_scope_key: string;
  last_started_at: string | null;
  last_succeeded_at: string | null;
  last_failed_at: string | null;
  last_error_code: string | null;
  last_error_message: string | null;
  projected_count: number;
  snapshot_state?: ContentProjectionSnapshotState;
  refresh_run_id?: string | null;
  refresh_phase?: 'hot' | 'reconciliation' | null;
  completed_page?: number;
  available_count?: number;
  is_total_final?: boolean;
  skipped_invalid_count?: number;
  snapshot_invalidated?: boolean;
};

export type ContentProjectionSnapshotState =
  | 'empty'
  | 'partial_running'
  | 'partial_failed'
  | 'complete_fresh'
  | 'complete_refreshing'
  | 'complete_failed';

export type ContentProjectionSyncState = Readonly<{
  contentType: MainserverContentType;
  lastStartedAt?: string;
  lastSucceededAt?: string;
  lastFailedAt?: string;
  lastErrorCode?: string;
  refreshRunId?: string;
  credentialRecovery?: import('./iam-api-content-types').ContentCredentialRecovery;
  isStale: boolean;
  isSyncRunning: boolean;
  hasSnapshot: boolean;
  snapshotState: ContentProjectionSnapshotState;
  refreshPhase?: 'hot' | 'reconciliation';
  completedPage: number;
  availableCount: number;
  isTotalFinal: boolean;
  skippedInvalidCount: number;
}>;

export const transferActorProjectionError = 'content_transfer_actor_projection_refresh_failed';

export type TransferActorReadContext = Readonly<{
  keycloakSubject: string;
  actorAccountId: string;
  organizationId?: string;
  actingPrincipalType: 'organization' | 'user';
  credentialFingerprint: string;
}>;

export type ContentProjectionSyncTarget = Readonly<{
  instanceId: string;
  keycloakSubject: string;
  actorAccountId?: string;
  auditActorAccountId?: string;
  actorDisplayName?: string;
  ownershipPrincipal?: Readonly<{ type: 'account' | 'organization'; id: string }>;
  preserveExistingContentState?: boolean;
  transferActorReadContext?: TransferActorReadContext;
  mutationRef?: string;
  contentType: MainserverContentType;
  organizationId?: string;
  actingPrincipalType?: 'organization' | 'user';
  credentialFingerprint?: string;
  authorizationMode?: 'credential_visible_compatibility' | 'exact';
}>;

export type TriggerProjectionRefreshResult = Readonly<{
  status: 'accepted' | 'already_running' | 'completed' | 'failed';
  syncStates: readonly ContentProjectionSyncState[];
}>;

export type MainserverProjectionMutationOperation = 'create' | 'update' | 'delete';

export type ProjectionRefreshTrigger =
  'manual' | 'mutation_follow_up' | 'reconciliation' | 'scheduler';

export type MainserverProjectionRowInput = Omit<
  IamContentListItem,
  'externalOwner' | 'ownerDisplayName' | 'access'
> &
  Readonly<{
    sourceEntityType: string;
    sourceEntityId: string;
  }>;

export type TransferActorProjection = Readonly<{
  target: ContentProjectionSyncTarget;
  row: MainserverProjectionRowInput;
}>;

export type ProjectionDbClient = Readonly<{
  query: <TRow = Record<string, unknown>>(
    text: string,
    values?: readonly unknown[]
  ) => Promise<{
    readonly rowCount: number | null;
    readonly rows: readonly TRow[];
  }>;
}>;

const buildProjectionScopeKey = (
  row: MainserverProjectionRowInput,
  fallbackOwnerSubjectId: string
): string =>
  [
    row.instanceId,
    row.contentType,
    row.sourceEntityType,
    row.sourceEntityId,
    row.organizationId ?? '',
    row.ownerUserId ?? (row.organizationId ? '' : fallbackOwnerSubjectId),
    row.ownerOrganizationId ?? '',
  ].join('::');

export const dedupeProjectionRows = (
  rows: readonly MainserverProjectionRowInput[],
  fallbackOwnerSubjectId: string
): readonly MainserverProjectionRowInput[] => {
  const deduped = new Map<string, MainserverProjectionRowInput>();

  for (const row of rows) {
    deduped.set(buildProjectionScopeKey(row, fallbackOwnerSubjectId), row);
  }

  return [...deduped.values()];
};

type OptionalProjectionItemFields = Pick<
  IamContentListItem,
  | 'organizationId'
  | 'ownerUserId'
  | 'ownerOrganizationId'
  | 'publishedAt'
  | 'publishFrom'
  | 'publishUntil'
  | 'currentRevisionRef'
  | 'lastAuditEventRef'
  | 'sourceDataProviderId'
  | 'sourceDataProviderName'
  | 'credentialSource'
  | 'credentialFingerprint'
  | 'authorizationMode'
>;

const pickPresentProjectionFields = (row: ProjectionRow): Partial<OptionalProjectionItemFields> =>
  Object.fromEntries(
    Object.entries({
      organizationId: row.organization_id,
      ownerUserId: row.owner_user_id,
      ownerOrganizationId: row.owner_organization_id,
      publishedAt: row.published_at,
      publishFrom: row.publish_from,
      publishUntil: row.publish_until,
      currentRevisionRef: row.current_revision_ref,
      lastAuditEventRef: row.last_audit_event_ref,
      sourceDataProviderId: row.source_data_provider_id,
      sourceDataProviderName: row.source_data_provider_name,
      credentialSource: row.credential_source,
      credentialFingerprint: row.credential_fingerprint,
      authorizationMode: row.authorization_mode,
    }).filter(([, value]) => typeof value === 'string' && value.length > 0)
  ) as Partial<OptionalProjectionItemFields>;

// The projection table requires timestamps. PostgreSQL's native sentinel preserves an unknown date.
export const UNKNOWN_PROJECTION_TIMESTAMP = '-infinity';
const knownProjectionTimestamp = (value: string): string | null =>
  value === UNKNOWN_PROJECTION_TIMESTAMP ? null : value;

const projectionItemId = (row: ProjectionRow): string =>
  row.content_type === 'projects.project' && row.resolved_content_id
    ? row.resolved_content_id
    : row.id;

export const mapProjectionRow = (row: ProjectionRow): IamContentListItem => ({
  id: projectionItemId(row),
  instanceId: row.instance_id,
  ...pickPresentProjectionFields(row),
  ...(row.external_owner ? { externalOwner: true } : {}),
  contentType: row.content_type,
  title: row.title,
  createdAt: knownProjectionTimestamp(row.created_at) ?? '',
  createdBy: row.created_by,
  updatedAt: knownProjectionTimestamp(row.updated_at) ?? '',
  updatedBy: row.updated_by,
  authorDisplayMode: row.author_display_mode,
  author: row.author_display_name,
  payload: row.payload_json,
  status: row.status,
  validationState: row.validation_state,
  historyRef: row.history_ref,
});

const compareNormalizedProjectionText = (left: string, right: string): number => {
  const normalizedLeft = left.toLocaleLowerCase('en-US');
  const normalizedRight = right.toLocaleLowerCase('en-US');
  if (normalizedLeft < normalizedRight) return -1;
  if (normalizedLeft > normalizedRight) return 1;
  return 0;
};

// Titles compare with the ICU rule `de-u-kn-true-ks-level2`, the same rule as the waste-management
// collation `public.sva_de_numeric`: umlauts sort like their base letter (the plain letter first on
// otherwise equal titles), case is ignored and numbers compare by value. Before comparing, this
// read model also skips leading special characters, which the database collation does not do:
// punctuation such as straight or typographic quotation marks, symbols, emoji including their
// variation selectors and other combining marks, whitespace and invisible format characters.
// Equal titles fall back to the id tie-breaker.
const projectionTitleCollator = new Intl.Collator('de', {
  usage: 'sort',
  numeric: true,
  sensitivity: 'accent',
});
const LEADING_TITLE_SPECIAL_CHARACTERS = /^(?:[0-9]\uFE0F?\u20E3|[\p{P}\p{S}\p{M}\p{Cf}\s])+/u;

const compareProjectionTitles = (left: string, right: string): number =>
  projectionTitleCollator.compare(
    left.replace(LEADING_TITLE_SPECIAL_CHARACTERS, ''),
    right.replace(LEADING_TITLE_SPECIAL_CHARACTERS, '')
  );

const compareOptionalProjectionValues = (
  left: string | null,
  right: string | null,
  direction: 1 | -1
): number => {
  if (left === null && right === null) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  return compareNormalizedProjectionText(left, right) * direction;
};

const resolveProjectionScopePriority = (row: ProjectionRow): number =>
  row.organization_id || row.owner_organization_id ? 2 : Number(Boolean(row.owner_user_id));

type ProjectionReader = Pick<ContentProjectionSyncTarget, 'actorAccountId' | 'organizationId'>;

const usesOwnerCredentials = (row: ProjectionRow, reader: ProjectionReader): boolean => {
  if (row.authorization_mode !== 'exact' || row.source_system !== 'mainserver') return false;
  const { owner_user_id: user, owner_organization_id: org, credential_source: source } = row;
  if (user && !org) return source === 'user' && user === reader.actorAccountId;
  return Boolean(org && !user && source === 'organization' && org === reader.organizationId);
};

export const comparePreferredProjectionRows = (
  left: ProjectionRow,
  right: ProjectionRow,
  reader: ProjectionReader
): number =>
  resolveProjectionScopePriority(right) - resolveProjectionScopePriority(left) ||
  right.updated_at.localeCompare(left.updated_at) ||
  Number(usesOwnerCredentials(right, reader)) - Number(usesOwnerCredentials(left, reader)) ||
  right.id.localeCompare(left.id);

export const compareProjectionRows = (
  left: Pick<ProjectionRow, 'id' | 'title' | 'created_at' | 'updated_at' | 'published_at'>,
  right: Pick<ProjectionRow, 'id' | 'title' | 'created_at' | 'updated_at' | 'published_at'>,
  sortBy: IamContentListQuery['sortBy'],
  sortDirection: IamContentListQuery['sortDirection']
): number => {
  const direction = sortDirection === 'asc' ? 1 : -1;
  let primaryResult: number;

  switch (sortBy) {
    case 'title':
      primaryResult = compareProjectionTitles(left.title, right.title) * direction;
      break;
    case 'createdAt':
      primaryResult = compareOptionalProjectionValues(
        knownProjectionTimestamp(left.created_at),
        knownProjectionTimestamp(right.created_at),
        direction
      );
      break;
    case 'publishedAt':
      primaryResult = compareOptionalProjectionValues(
        left.published_at,
        right.published_at,
        direction
      );
      break;
    default:
      primaryResult = compareOptionalProjectionValues(
        knownProjectionTimestamp(left.updated_at),
        knownProjectionTimestamp(right.updated_at),
        direction
      );
  }

  return primaryResult !== 0 ? primaryResult : left.id.localeCompare(right.id);
};

export const sortLanguageOrderedProjectionRows = (
  rows: readonly ProjectionRow[]
): ProjectionRow[] => {
  const collators = new Map<string, Intl.Collator>();
  const sortValues = rows.map((row) => {
    const data = row.payload_json;
    const payload =
      data && typeof data === 'object' && !Array.isArray(data)
        ? (data as Readonly<Record<string, unknown>>)
        : {};
    const language = typeof payload.languageCode === 'string' ? payload.languageCode.trim() : '';
    const languageCode = language.toLowerCase() || 'und';
    const weight = payload.sortWeight;
    let collator = collators.get(languageCode);
    if (!collator) {
      try {
        collator = new Intl.Collator(languageCode, { numeric: true, sensitivity: 'base' });
      } catch {
        collator = projectionTitleCollator;
      }
      collators.set(languageCode, collator);
    }
    return {
      row,
      languageCode,
      weight: typeof weight === 'number' && Number.isInteger(weight) ? weight : 0,
      collator,
    };
  });
  return sortValues
    .sort(
      (left, right) =>
        compareNormalizedProjectionText(left.languageCode, right.languageCode) ||
        left.weight - right.weight ||
        left.collator.compare(left.row.title, right.row.title) ||
        (left.row.source_entity_id ?? left.row.id).localeCompare(
          right.row.source_entity_id ?? right.row.id
        )
    )
    .map(({ row }) => row);
};

const buildProjectionDeduplicationKey = (row: ProjectionRow): string => {
  // A bound FeaturedProject and its local IAM core open the same editor.
  if (row.content_type === 'projects.project' && (row.source_system === 'iam' || row.resolved_content_id)) {
    return `projects.project::${projectionItemId(row)}`;
  }
  return row.source_system === 'mainserver'
    ? ['mainserver', row.source_entity_type, row.source_entity_id].join('::')
    : row.id;
};

export const selectProjectionRows = (
  rows: readonly ProjectionRow[],
  target: ContentProjectionSyncTarget
) => {
  const dedupedRows = new Map<string, ProjectionRow>();
  for (const row of rows) {
    const deduplicationKey = buildProjectionDeduplicationKey(row);
    const existingRow = dedupedRows.get(deduplicationKey);
    if (existingRow && existingRow.source_system !== row.source_system) {
      // Keep the authorized Mainserver row with its credential binding, never merge owner fields.
      if (row.source_system === 'mainserver') dedupedRows.set(deduplicationKey, row);
    } else if (!existingRow || comparePreferredProjectionRows(row, existingRow, target) < 0) {
      dedupedRows.set(deduplicationKey, row);
    }
  }
  return [...dedupedRows.values()];
};
