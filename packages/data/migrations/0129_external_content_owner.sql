-- +goose Up
ALTER TABLE iam.external_content_references
  ADD COLUMN confirmed_provider_id text,
  ADD COLUMN confirmed_provider_name text,
  ADD COLUMN confirmed_provider_version timestamptz,
  ADD COLUMN confirmed_mainserver_config_ref text;

ALTER TABLE iam.content_history
  DROP CONSTRAINT content_history_origin_chk,
  DROP CONSTRAINT content_history_coverage_chk,
  ADD CONSTRAINT content_history_origin_coverage_chk CHECK (
    (origin = 'studio' AND coverage = 'studio_mutations') OR
    (origin = 'mainserver' AND coverage = 'ownership_observation' AND actor_account_id IS NULL)
  );

-- +goose Down
-- Refuse rollback if it would mislabel existing external observations.
ALTER TABLE iam.content_history
  DROP CONSTRAINT content_history_origin_coverage_chk,
  ADD CONSTRAINT content_history_origin_chk CHECK (origin = 'studio'),
  ADD CONSTRAINT content_history_coverage_chk CHECK (coverage = 'studio_mutations');

ALTER TABLE iam.external_content_references
  DROP COLUMN confirmed_provider_id,
  DROP COLUMN confirmed_provider_name,
  DROP COLUMN confirmed_provider_version,
  DROP COLUMN confirmed_mainserver_config_ref;
