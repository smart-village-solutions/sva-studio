-- +goose Up
ALTER TABLE iam.mainserver_mutation_journal
  ADD COLUMN gallery_write_scope text,
  ADD COLUMN gallery_write_outcome text,
  ADD CONSTRAINT mainserver_mutation_journal_gallery_write_chk CHECK (
    gallery_write_outcome IS NULL
    OR (gallery_write_scope IS NOT NULL AND gallery_write_outcome IN ('applied', 'not_applied'))
  );

CREATE UNIQUE INDEX mainserver_mutation_journal_gallery_write_idx
  ON iam.mainserver_mutation_journal (instance_id, gallery_write_scope)
  WHERE gallery_write_scope IS NOT NULL AND gallery_write_outcome IS NULL;

-- +goose Down
DROP INDEX iam.mainserver_mutation_journal_gallery_write_idx;
ALTER TABLE iam.mainserver_mutation_journal
  DROP CONSTRAINT mainserver_mutation_journal_gallery_write_chk,
  DROP COLUMN gallery_write_outcome,
  DROP COLUMN gallery_write_scope;
