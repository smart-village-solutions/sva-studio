-- +goose Up
INSERT INTO iam.external_interface_types (type_key, owner_kind, owner_id, display_name, category, public_schema_json, secret_schema_json, status_check_kind)
VALUES ('thingsboard','host','host','ThingsBoard','api','{"origin":{"type":"string"}}','{"apiKey":{"type":"string"}}','thingsboard');

CREATE UNIQUE INDEX idx_instance_thingsboard_interface ON iam.instance_external_interfaces (instance_id) WHERE type_key = 'thingsboard';

CREATE TABLE iam.measurement_networks (
  instance_id text PRIMARY KEY REFERENCES iam.instances(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES iam.organizations(id),
  interface_id text NOT NULL REFERENCES iam.instance_external_interfaces(id),
  origin text NOT NULL,
  tenant_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 128),
  stale_hours integer NOT NULL CHECK (stale_hours BETWEEN 1 AND 8760)
);
CREATE TABLE iam.measurement_assignments (
  instance_id text NOT NULL REFERENCES iam.measurement_networks(instance_id) ON DELETE CASCADE,
  content_id uuid NOT NULL REFERENCES iam.contents(id) ON DELETE CASCADE,
  origin text NOT NULL,
  tenant_id uuid NOT NULL,
  device_id uuid NOT NULL,
  valid_from timestamptz NOT NULL DEFAULT clock_timestamp(),
  valid_until timestamptz CHECK (valid_until > valid_from),
  snapshot jsonb NOT NULL,
  pending_change jsonb,
  last_export jsonb,
  observed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (instance_id, content_id, valid_from)
);
CREATE UNIQUE INDEX idx_measurement_active_device ON iam.measurement_assignments (origin,tenant_id,device_id) WHERE valid_until IS NULL;
CREATE UNIQUE INDEX idx_measurement_active_station ON iam.measurement_assignments (content_id) WHERE valid_until IS NULL;
ALTER TABLE iam.measurement_networks ENABLE ROW LEVEL SECURITY;
ALTER TABLE iam.measurement_networks FORCE ROW LEVEL SECURITY;
ALTER TABLE iam.measurement_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE iam.measurement_assignments FORCE ROW LEVEL SECURITY;
CREATE POLICY measurement_network_tenant ON iam.measurement_networks TO iam_app
  USING (instance_id = iam.current_instance_id()) WITH CHECK (instance_id = iam.current_instance_id());
CREATE POLICY measurement_assignment_tenant ON iam.measurement_assignments TO iam_app
  USING (instance_id = iam.current_instance_id()) WITH CHECK (instance_id = iam.current_instance_id());
GRANT SELECT, INSERT, UPDATE ON iam.measurement_networks, iam.measurement_assignments TO iam_app;

-- +goose Down
-- +goose StatementBegin
DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM iam.measurement_networks)
 OR EXISTS (SELECT 1 FROM iam.instance_external_interfaces WHERE type_key='thingsboard') THEN
   RAISE EXCEPTION 'Export and reconcile measurement assignments before rollback';
 END IF;
END $$;
-- +goose StatementEnd
DROP TABLE iam.measurement_assignments;
DROP TABLE iam.measurement_networks;
DROP INDEX iam.idx_instance_thingsboard_interface;
DELETE FROM iam.external_interface_types WHERE type_key='thingsboard';
