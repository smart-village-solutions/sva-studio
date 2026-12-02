import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

describe('external interface migrations', () => {
  it('registers the map geocoding host type in IAM migrations', () => {
    const currentDir = dirname(fileURLToPath(import.meta.url));
    const migrationsDir = join(currentDir, '../../migrations');
    const migrationSql = readdirSync(migrationsDir)
      .filter((entry) => entry.endsWith('.sql'))
      .sort()
      .map((entry) => readFileSync(join(migrationsDir, entry), 'utf8'))
      .join('\n');

    expect(migrationSql).toContain("'map_geocoding'");
  });

  it('restores the pre-existing map geocoding type when repair migration 0081 is rolled back', () => {
    const currentDir = dirname(fileURLToPath(import.meta.url));
    const migrationSql = readFileSync(
      join(currentDir, '../../migrations/0081_iam_external_interface_map_geocoding_repair.sql'),
      'utf8'
    );
    const downSql = migrationSql.split('-- +goose Down')[1];

    expect(downSql).toContain('INSERT INTO iam.external_interface_types');
    expect(downSql).toContain("'map_geocoding'");
    expect(downSql).not.toContain('DELETE FROM iam.external_interface_types');
  });
});
