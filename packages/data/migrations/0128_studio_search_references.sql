-- +goose Up
CREATE TABLE iam.studio_search_references (
  instance_id text NOT NULL REFERENCES iam.instances(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  keywords text[] NOT NULL CHECK (cardinality(keywords) BETWEEN 1 AND 20),
  description text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 500),
  url text NOT NULL CHECK (char_length(url) BETWEEN 1 AND 2048),
  status text NOT NULL CHECK (status IN ('draft', 'published', 'withdrawn')),
  revision integer NOT NULL CHECK (revision > 0),
  indexed_revision integer CHECK (indexed_revision BETWEEN 1 AND revision),
  index_job_id uuid,
  PRIMARY KEY (instance_id, id)
);

ALTER TABLE iam.studio_search_references ENABLE ROW LEVEL SECURITY;
ALTER TABLE iam.studio_search_references FORCE ROW LEVEL SECURITY;

CREATE POLICY studio_search_references_tenant ON iam.studio_search_references TO iam_app
  USING (instance_id = iam.current_instance_id())
  WITH CHECK (instance_id = iam.current_instance_id());

GRANT SELECT, INSERT, UPDATE ON iam.studio_search_references TO iam_app;

-- +goose Down
DROP TABLE iam.studio_search_references;
