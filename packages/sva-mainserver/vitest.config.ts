import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import { sharedCoverageConfig } from '../../vitest.config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    exclude: ['dist/**', 'coverage/**', 'node_modules/**'],
    environment: 'node',
    fileParallelism: false,
    maxWorkers: 1,
    testTimeout: 10_000,
    coverage: sharedCoverageConfig,
  },
  resolve: {
    alias: {
      '@sva/core/rich-text-html': resolve(__dirname, '../core/src/rich-text-html.ts'),
      '@sva/core/rich-text-html-policy': resolve(__dirname, '../core/src/rich-text-html-policy.ts'),
      '@sva/core/security': resolve(__dirname, '../core/src/security/index.ts'),
      '@sva/core': resolve(__dirname, '../core/src/index.ts'),
      '@sva/auth-runtime/server': resolve(__dirname, '../auth-runtime/src/server.ts'),
      '@sva/auth-runtime': resolve(__dirname, '../auth-runtime/src/index.ts'),
      '@sva/iam-admin/encryption': resolve(__dirname, '../iam-admin/src/encryption.ts'),
      '@sva/iam-admin': resolve(__dirname, '../iam-admin/src/index.ts'),
      '@sva/iam-core': resolve(__dirname, '../iam-core/src/index.ts'),
      '@sva/iam-governance/dsr-export-payload': resolve(
        __dirname,
        '../iam-governance/src/dsr-export-payload.ts'
      ),
      '@sva/data-repositories/server': resolve(__dirname, '../data-repositories/src/server.ts'),
      '@sva/data-repositories': resolve(__dirname, '../data-repositories/src/index.ts'),
      '@sva/instance-registry/http-contracts': resolve(
        __dirname,
        '../instance-registry/src/http-contracts.ts'
      ),
      '@sva/instance-registry/http-guards': resolve(
        __dirname,
        '../instance-registry/src/http-guards.ts'
      ),
      '@sva/instance-registry/http-instance-handlers': resolve(
        __dirname,
        '../instance-registry/src/http-instance-handlers.ts'
      ),
      '@sva/instance-registry/http-mutation-handlers': resolve(
        __dirname,
        '../instance-registry/src/http-mutation-handlers.ts'
      ),
      '@sva/instance-registry/provisioning-auth': resolve(
        __dirname,
        '../instance-registry/src/provisioning-auth.ts'
      ),
      '@sva/instance-registry/provisioning-auth-state': resolve(
        __dirname,
        '../instance-registry/src/provisioning-auth-state.ts'
      ),
      '@sva/instance-registry/provisioning-worker': resolve(
        __dirname,
        '../instance-registry/src/provisioning-worker.ts'
      ),
      '@sva/instance-registry/runtime-wiring': resolve(
        __dirname,
        '../instance-registry/src/runtime-wiring.ts'
      ),
      '@sva/instance-registry/service-keycloak': resolve(
        __dirname,
        '../instance-registry/src/service-keycloak.ts'
      ),
      '@sva/instance-registry/service-keycloak-execution': resolve(
        __dirname,
        '../instance-registry/src/service-keycloak-execution.ts'
      ),
      '@sva/instance-registry/service-keycloak-execution-shared': resolve(
        __dirname,
        '../instance-registry/src/service-keycloak-execution-shared.ts'
      ),
      '@sva/instance-registry/service-types': resolve(
        __dirname,
        '../instance-registry/src/service-types.ts'
      ),
      '@sva/instance-registry': resolve(__dirname, '../instance-registry/src/index.ts'),
      '@sva/media': resolve(__dirname, '../media/src/index.ts'),
      '@sva/monitoring-client/logger-provider.server': resolve(
        __dirname,
        '../monitoring-client/src/logger-provider.server.ts'
      ),
      '@sva/monitoring-client/server': resolve(__dirname, '../monitoring-client/src/server.ts'),
      '@sva/monitoring-client/logging': resolve(__dirname, '../monitoring-client/src/logging.ts'),
      '@sva/monitoring-client': resolve(__dirname, '../monitoring-client/src/index.ts'),
      '@sva/plugin-construction-sites': resolve(
        __dirname,
        '../plugin-construction-sites/src/contract.ts'
      ),
      '@sva/plugin-events': resolve(__dirname, '../plugin-events/src/events.contract.ts'),
      '@sva/plugin-jobs': resolve(__dirname, '../plugin-jobs/src/contract.ts'),
      '@sva/plugin-ssf/provisioning': resolve(__dirname, '../plugin-ssf/src/provisioning.ts'),
      '@sva/plugin-sdk/content-media': resolve(
        __dirname,
        '../plugin-sdk/src/content-media-contracts-public-api.ts'
      ),
      '@sva/plugin-sdk/temporal': resolve(__dirname, '../plugin-sdk/src/temporal.ts'),
      '@sva/plugin-sdk': resolve(__dirname, '../plugin-sdk/src/index.ts'),
      '@sva/studio-module-iam': resolve(__dirname, '../studio-module-iam/src/index.ts'),
      '@sva/media': resolve(__dirname, '../media/src/index.ts'),
      '@sva/routing/auth': resolve(__dirname, '../routing/src/auth.routes.ts'),
      '@sva/routing/server': resolve(__dirname, '../routing/src/index.server.ts'),
      '@sva/routing': resolve(__dirname, '../routing/src/index.ts'),
      '@sva/server-runtime': resolve(__dirname, '../server-runtime/src/index.ts'),
      '@sva/waste-management-runtime/repositories': resolve(
        __dirname,
        '../waste-management-runtime/src/repositories.ts'
      ),
      '@sva/waste-management-runtime/server': resolve(
        __dirname,
        '../waste-management-runtime/src/server.ts'
      ),
    },
  },
});
