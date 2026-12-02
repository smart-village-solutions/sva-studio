-- +goose Up
ALTER TABLE iam.app_translation_manifests
  DROP CONSTRAINT app_translation_manifests_contract_id_manifest_version_key,
  ADD CONSTRAINT app_translation_manifests_source_key UNIQUE (contract_id, manifest_version, digest);

-- +goose Down
-- +goose StatementBegin
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM iam.app_translation_manifests
    GROUP BY contract_id, manifest_version HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'app_translation_source_revisions_in_use';
  END IF;
END;
$$;
ALTER TABLE iam.app_translation_manifests
  DROP CONSTRAINT app_translation_manifests_source_key,
  ADD CONSTRAINT app_translation_manifests_contract_id_manifest_version_key UNIQUE (contract_id, manifest_version);
-- +goose StatementEnd
