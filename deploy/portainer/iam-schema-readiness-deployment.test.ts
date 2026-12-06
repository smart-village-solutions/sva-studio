import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

vi.mock('@sva/auth-runtime/server', () => ({
  revealField: () => 'redacted-test-secret',
}));

const readRepoFile = (path: string) =>
  readFileSync(resolve(import.meta.dirname, '../..', path), 'utf8');

describe('IAM schema readiness deployment contract', () => {
  const bootstrapEntrypoint = readRepoFile('deploy/portainer/bootstrap-entrypoint.sh');
  it('does not derive registry tenants from the runtime allowlist', () => {
    expect(bootstrapEntrypoint).not.toContain('SVA_ALLOWED_INSTANCE_IDS');
    expect(bootstrapEntrypoint).toContain(
      "SELECT id FROM iam.instances WHERE status = 'active' ORDER BY id"
    );
  });

  const candidatePreflight = readRepoFile('deploy/portainer/candidate-preflight.mjs');
  const migrateEntrypoints = [
    readRepoFile('migrate-entrypoint.sh'),
    readRepoFile('deploy/portainer/migrate-entrypoint.sh'),
  ];
  const appEntrypoints = [
    readRepoFile('entrypoint.sh'),
    readRepoFile('deploy/portainer/entrypoint.sh'),
  ];
  const provisionerEntrypoints = [
    readRepoFile('provisioner-entrypoint.sh'),
    readRepoFile('deploy/portainer/provisioner-entrypoint.sh'),
  ];
  const dockerfiles = [readRepoFile('Dockerfile'), readRepoFile('deploy/portainer/Dockerfile')];
  const localBootstrap = readRepoFile('packages/data/scripts/bootstrap-app-user.sh');
  const runtimeArtifactVerifier = readRepoFile('scripts/ci/verify-runtime-artifact.sh');
  const verifier = readRepoFile('deploy/portainer/verify-iam-schema.mjs');
  const standaloneProvisioner = readRepoFile('deploy/standalone/keycloak-provisioner.compose.yml');
  const standaloneKasselIngress = readRepoFile('deploy/standalone/kassel-ingress.compose.yml');
  const standaloneUp = readRepoFile('deploy/standalone/up.sh');
  const standaloneRunbook = readRepoFile('docs/operations/ssf-standalone-hosts.md');

  it('starts the configured SSF worker and excludes its entrypoint from the standard image', () => {
    for (const entrypoint of provisionerEntrypoints) {
      expect(entrypoint).toContain('SVA_STUDIO_DISTRIBUTION:-studio');
      expect(entrypoint).toContain('provisioning_worker_entrypoint=./ssf-provisioning-worker.mjs');
      expect(entrypoint).toContain(
        'provisioning_worker_entrypoint=node_modules/@sva/auth-runtime/dist/iam-instance-registry/worker.js'
      );
      expect(entrypoint).toContain(
        'node --import ./otel-bootstrap.mjs "${provisioning_worker_entrypoint}"'
      );
    }
    for (const dockerfile of dockerfiles) {
      expect(dockerfile).toContain(
        '/workspace/apps/sva-studio-react/src/lib/ssf-provisioning-worker.mjs ./ssf-provisioning-worker.mjs'
      );
    }
    expect(dockerfiles[0]).toContain('ssf-provisioning-worker.mjs ;;');
  });

  it('ships the standalone Keycloak provisioner as a digest-bound internal service', () => {
    expect(standaloneProvisioner).toContain('provisioner:');
    expect(standaloneProvisioner).toContain('migrate:');
    expect(standaloneProvisioner.match(/image: \$\{SVA_IMAGE_REF:/gu)).toHaveLength(3);
    expect(standaloneProvisioner).toContain('./provisioner-entrypoint.sh');
    expect(standaloneProvisioner).toContain(
      "SVA_INSTANCE_PROVISIONER_INTERNAL_BASE_URL: 'http://provisioner:3000'"
    );
    expect(standaloneProvisioner).toContain('./runtime.env');
    expect(standaloneProvisioner).toContain("SVA_INSTANCE_PROVISIONER_LOCAL_HANDLING: 'true'");
    expect(standaloneProvisioner).toContain("SVA_PROVISIONER_COMBINED_WORKER: 'true'");
    expect(standaloneProvisioner).not.toContain(
      'node_modules/@sva/auth-runtime/dist/iam-instance-registry/worker.js'
    );
    expect(standaloneProvisioner).toContain('name: sva-studio-ssf_internal');
    expect(standaloneProvisioner).toContain('name: ssf-backend_default');
    expect(standaloneProvisioner).not.toContain('ports:');
    expect(standaloneProvisioner).not.toContain('traefik');
    expect(standaloneProvisioner).toContain('./migrate-entrypoint.sh');
    expect(standaloneProvisioner).toContain("SSF_PLUGIN_DATABASE_ENABLED: 'true'");
    expect(standaloneProvisioner).toMatch(
      /migrate:[\s\S]*?networks:\n\s+- studio-internal\n\n  provisioner:/u
    );
    expect(standaloneRunbook).toContain('keycloak-provisioner.compose.yml');
    expect(standaloneRunbook).toContain('ps app provisioner');
  });

  it('pins the Kassel app to the Traefik docker service contract', () => {
    expect(standaloneKasselIngress).toContain("traefik.enable: 'true'");
    expect(standaloneKasselIngress).toContain('traefik.docker.network: ssf-backend_default');
    expect(standaloneKasselIngress).toContain(
      "traefik.http.services.sva-studio-ssf.loadbalancer.server.port: '3000'"
    );
    expect(standaloneKasselIngress).toContain('- ssf-edge');
    expect(standaloneKasselIngress).toContain(
      'SVA_KASSEL_TRAEFIK_SERVICE: ${SVA_KASSEL_TRAEFIK_SERVICE:-sva-studio-ssf@docker}'
    );
  });

  it('ships the SSF migrator and migrations in every Studio runtime image', () => {
    for (const dockerfile of dockerfiles) {
      expect(dockerfile).toContain(
        '/workspace/deploy/portainer/migrate-ssf-plugin.mjs ./migrate-ssf-plugin.mjs'
      );
      expect(dockerfile).toContain(
        '/workspace/deploy/portainer/ssf-plugin-database-config.mjs ./ssf-plugin-database-config.mjs'
      );
      expect(dockerfile).toContain(
        '/workspace/packages/plugin-ssf/migrations ./packages/plugin-ssf/migrations'
      );
    }
  });

  it('isolates the Kassel Traefik writer mount to the standalone provisioner', () => {
    expect(standaloneKasselIngress).toContain('provisioner:');
    expect(standaloneKasselIngress).toContain('app:');
    expect(standaloneKasselIngress.match(/^\s+SVA_KASSEL_PUBLIC_AUTH_ORIGIN:/gmu)).toHaveLength(2);
    expect(standaloneKasselIngress).toContain(
      '${SVA_KASSEL_TRAEFIK_DYNAMIC_DIR_HOST:?SVA_KASSEL_TRAEFIK_DYNAMIC_DIR_HOST must be set}'
    );
    expect(standaloneKasselIngress).toContain('/var/lib/sva-studio/traefik-dynamic');
    expect(standaloneKasselIngress).toContain("SVA_TENANT_INGRESS_MODE: 'kassel-traefik-file'");
    expect(standaloneKasselIngress).not.toContain('docker.sock');
    expect(standaloneKasselIngress).not.toContain('letsencrypt');
    expect(standaloneKasselIngress).toContain('ingress-dir-init:');
    expect(standaloneKasselIngress).toContain(
      'install -d -o 1000 -g 1000 -m 0750 /var/lib/sva-studio/traefik-dynamic'
    );
    expect(standaloneKasselIngress).toContain('condition: service_completed_successfully');
  });

  it.each([
    '',
    'ghcr.io/smart-village-solutions/sva-studio:latest',
    `evil.example/studio@sha256:${'a'.repeat(64)}`,
    `@sha256:${'a'.repeat(64)}`,
    `ghcr.io/smart-village-solutions/sva-studio@sha256:${'a'.repeat(63)}`,
    `ghcr.io/smart-village-solutions/sva-studio@sha256:${'A'.repeat(64)}`,
  ])('rejects mutable or malformed standalone image reference %s', (imageRef) => {
    const result = spawnSync('sh', ['deploy/standalone/up.sh', '--validate-only'], {
      cwd: resolve(import.meta.dirname, '../..'),
      encoding: 'utf8',
      env: { ...process.env, SVA_IMAGE_REF: imageRef },
    });
    expect(result.status).toBe(64);
  });

  it('accepts a full immutable standalone image reference', () => {
    const result = spawnSync('sh', ['deploy/standalone/up.sh', '--validate-only'], {
      cwd: resolve(import.meta.dirname, '../..'),
      encoding: 'utf8',
      env: {
        ...process.env,
        SVA_IMAGE_REF: `ghcr.io/smart-village-solutions/sva-studio@sha256:${'a'.repeat(64)}`,
      },
    });
    expect(result.status).toBe(0);
    expect(standaloneUp).toContain('-f app.compose.yml');
    expect(standaloneUp).toContain('-f keycloak-provisioner.compose.yml');
    expect(standaloneUp).toContain('SVA_TENANT_INGRESS_MODE:-external');
    expect(standaloneUp).toContain('-f kassel-ingress.compose.yml');
    expect(standaloneUp).toContain('run --rm migrate');
    expect(standaloneUp).toContain('up -d app provisioner');
    expect(standaloneUp.indexOf('run --rm migrate')).toBeLessThan(
      standaloneUp.indexOf('up -d app provisioner')
    );
  });

  it('accepts an approved tagged image only when it is pinned to a digest', () => {
    const result = spawnSync('sh', ['deploy/standalone/up.sh', '--validate-only'], {
      cwd: resolve(import.meta.dirname, '../..'),
      encoding: 'utf8',
      env: {
        ...process.env,
        SVA_IMAGE_REF: `ghcr.io/smart-village-solutions/sva-studio:release@sha256:${'b'.repeat(64)}`,
      },
    });
    expect(result.status).toBe(0);
  });

  it('accepts an immutable SSF distribution image reference', () => {
    const result = spawnSync('sh', ['deploy/standalone/up.sh', '--validate-only'], {
      cwd: resolve(import.meta.dirname, '../..'),
      encoding: 'utf8',
      env: {
        ...process.env,
        SVA_IMAGE_REF: `ghcr.io/smart-village-solutions/sva-studio-ssf@sha256:${'c'.repeat(64)}`,
      },
    });
    expect(result.status).toBe(0);
  });

  it('ships one canonical verifier in both runtime images', () => {
    for (const dockerfile of dockerfiles) {
      expect(dockerfile).toContain('verify-iam-schema.mjs');
    }
    expect(verifier).toContain('@sva/auth-runtime/schema-guard');
    expect(verifier).toContain('runGraphileWorkerReadinessForConnection');
    expect(verifier).not.toContain("from 'pg'");
    expect(verifier).not.toContain("to_regclass('iam.instance_waste_data_sources')");
  });

  it('runs the verifier after migration and bootstrap and before app startup', () => {
    for (const entrypoint of migrateEntrypoints) {
      expect(entrypoint.indexOf('goosew.sh')).toBeLessThan(
        entrypoint.indexOf('node ./verify-iam-schema.mjs --iam-only')
      );
      expect(entrypoint).toContain('node ./verify-iam-schema.mjs --iam-only');
    }
    expect(bootstrapEntrypoint).not.toContain('DO $schema_guard$');
    expect(bootstrapEntrypoint).toContain('node ./verify-iam-schema.mjs');
    expect(bootstrapEntrypoint).not.toContain('node ./verify-iam-schema.mjs --iam-only');
    for (const entrypoint of appEntrypoints) {
      expect(entrypoint).toContain('node ./verify-iam-schema.mjs');
      expect(entrypoint).not.toContain('node ./verify-iam-schema.mjs --iam-only');
      expect(entrypoint.indexOf('node ./verify-iam-schema.mjs')).toBeLessThan(
        entrypoint.lastIndexOf('exec "$@"')
      );
    }
    for (const entrypoint of provisionerEntrypoints) {
      expect(entrypoint.indexOf('node ./verify-iam-schema.mjs')).toBeLessThan(
        entrypoint.indexOf('iam-instance-registry/worker.js')
      );
    }
  });

  it('uses stable phase exit codes when remote logs are unavailable', () => {
    expect(candidatePreflight).toContain("code: 'PROMOTE_PREFLIGHT_CONFIG_INVALID'");
    expect(candidatePreflight).toContain('exitCode: 24');
    expect(candidatePreflight).toContain('process.exitCode = failure.exitCode');
    for (const entrypoint of migrateEntrypoints) {
      expect(entrypoint).toContain('"${GOOSE_CONFIG_PATH}")" || exit 36');
      expect(entrypoint).toContain('postgres "${db_string}" up || exit 32');
      expect(entrypoint).toContain('node "${GRAPHILE_WORKER_MIGRATOR}" || exit 33');
      expect(entrypoint).toContain('node ./verify-iam-schema.mjs --iam-only || exit 34');
      expect(entrypoint).toContain('node "${WASTE_TENANT_MIGRATOR}" || exit 35');
    }
    expect(bootstrapEntrypoint).toContain('-f "${tmp_sql}" || exit 43');
    expect(bootstrapEntrypoint).toContain('node ./verify-iam-schema.mjs || exit 44');
  });

  it('classifies candidate failures from one rule source', async () => {
    const { classifyCandidateFailure } = await import('./candidate-preflight.mjs');

    expect(classifyCandidateFailure('candidate_runtime_profile_mismatch')).toEqual(
      expect.objectContaining({ code: 'PROMOTE_PREFLIGHT_CONFIG_INVALID', exitCode: 24 })
    );
    expect(classifyCandidateFailure('unexpected')).toEqual({
      code: 'PROMOTE_INTERNAL_ERROR',
      exitCode: 25,
    });
  });

  it.each([
    ['ENOTFOUND', 'ONESHOT_DATABASE_DNS_FAILED'],
    ['EAI_AGAIN', 'ONESHOT_DATABASE_DNS_FAILED'],
    ['ECONNREFUSED', 'ONESHOT_DATABASE_CONNECTION_FAILED'],
    ['08006', 'ONESHOT_DATABASE_CONNECTION_FAILED'],
    ['28P01', 'ONESHOT_DATABASE_AUTH_FAILED'],
    ['42501', 'ONESHOT_DATABASE_PERMISSION_DENIED'],
    ['3D000', 'CANDIDATE_DATABASE_NOT_FOUND'],
    ['unlisted', 'ONESHOT_UNKNOWN_TASK_FAILURE'],
  ])(
    'preserves the candidate failure class for %s without remote logs',
    async (errorCode, expected) => {
      const { classifyCandidateFailure } = await import('./candidate-preflight.mjs');
      const { classifyOneShotDiagnostic } =
        await import('../../scripts/ops/runtime/one-shot-job-lifecycle.ts');

      const failure = classifyCandidateFailure(
        'opaque driver message with a database URL',
        errorCode
      );
      expect(classifyOneShotDiagnostic(undefined, 'candidate', failure.exitCode)).toBe(expected);
      expect(JSON.stringify(failure)).not.toContain('database URL');
    }
  );

  it('grants only the migration-ledger columns required by the app verifier', () => {
    for (const bootstrap of [bootstrapEntrypoint, localBootstrap]) {
      expect(bootstrap).toContain(
        'GRANT SELECT (version_id, is_applied) ON TABLE public.goose_db_version'
      );
      expect(bootstrap).not.toContain('GRANT SELECT ON TABLE public.goose_db_version');
    }
  });

  it('provides the migration directory when verifying the final app artifact', () => {
    expect(runtimeArtifactVerifier).toContain(
      'MIGRATIONS_DIR="${WORKSPACE_ROOT}/packages/data/migrations"'
    );
  });

  it('retains the schema guard default when no migration directory is configured', () => {
    expect(verifier).toMatch(
      /migrationsDirectory\s*\?\s*resolveExpectedGooseMigrationFromDirectory\(migrationsDirectory\)\s*:\s*resolveExpectedGooseMigrationFromDirectory\(\)/
    );
  });
});
