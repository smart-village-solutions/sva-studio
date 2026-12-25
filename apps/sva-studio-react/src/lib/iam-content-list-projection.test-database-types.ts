import type { ProjectionRow } from './iam-content-list-projection.server.js';

type OptionalTestProjectionField =
  | 'projection_scope_key'
  | 'owner_user_id'
  | 'owner_organization_id'
  | 'author_display_mode'
  | 'source_data_provider_id'
  | 'source_data_provider_name'
  | 'credential_source'
  | 'credential_fingerprint'
  | 'authorization_mode';

export type TestProjectionRow = Omit<ProjectionRow, OptionalTestProjectionField | 'payload_json'> &
  Partial<Pick<ProjectionRow, OptionalTestProjectionField>> & {
    owner_subject_id: string | null;
    payload_json: Record<string, unknown>;
  };

export const readNullableString = (value: unknown): string | null =>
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
