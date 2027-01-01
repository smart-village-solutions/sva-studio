-- +goose Up
CREATE TABLE iam.event_templates (
  instance_id text NOT NULL,
  organization_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  draft jsonb NOT NULL CHECK (jsonb_typeof(draft) = 'object'),
  PRIMARY KEY (instance_id, organization_id, id),
  FOREIGN KEY (instance_id, organization_id) REFERENCES iam.organizations(instance_id, id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX event_templates_name ON iam.event_templates (instance_id, organization_id, lower(btrim(name)));
ALTER TABLE iam.event_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE iam.event_templates FORCE ROW LEVEL SECURITY;
CREATE POLICY event_templates_tenant ON iam.event_templates TO iam_app
  USING (instance_id = iam.current_instance_id())
  WITH CHECK (instance_id = iam.current_instance_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON iam.event_templates TO iam_app;

-- +goose Down
DROP TABLE iam.event_templates;
