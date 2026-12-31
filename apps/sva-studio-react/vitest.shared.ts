import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import {
  createInstalledPluginInputsPlugin,
  createModulePublicCodePlugin,
} from './plugin-installed-inputs.vite.js';

export const appRoot = fileURLToPath(new URL('.', import.meta.url));
export const studioMswSetupFile = fileURLToPath(
  new URL(import.meta.resolve('tooling-testing/msw/setup'))
);
export const prGateExcludedTestFiles = [
  'src/lib/plugins.test.ts',
  'src/**/*.postgres.integration.test.ts',
] as const;

export const sharedVitestConfig = defineConfig({
  root: appRoot,
  plugins: [
    createInstalledPluginInputsPlugin(appRoot, 'studio'),
    createModulePublicCodePlugin(appRoot, 'studio', []),
  ],
  resolve: {
    tsconfigPaths: true,
    alias: {
      '#studio-plugin-runtime-factories': 'virtual:studio-empty-plugin-runtime-factories',
      '#studio-mainserver-generic-type-inputs': fileURLToPath(
        new URL('./src/lib/mainserver-generic-type-inputs.studio.server.ts', import.meta.url)
      ),
      '#studio-plugin-catalog-inputs': fileURLToPath(
        new URL('./src/lib/plugin-catalog-inputs.studio.ts', import.meta.url)
      ),
      '#studio-module-iam-inputs': fileURLToPath(
        new URL('./src/lib/module-iam-inputs.studio.ts', import.meta.url)
      ),
      '#studio-plugin-operation-runtime': fileURLToPath(
        new URL('./src/lib/plugin-operation-runtime.server.ts', import.meta.url)
      ),
      '#studio-plugin-operation-inputs': fileURLToPath(
        new URL('./src/lib/plugin-operation-inputs.studio.server.ts', import.meta.url)
      ),
      '#studio-ssf-admin-login-directory': fileURLToPath(
        new URL('./src/lib/ssf-admin-login-directory.excluded.server.ts', import.meta.url)
      ),
      '#studio-plugin-server-inputs': fileURLToPath(
        new URL('./src/lib/plugin-server-inputs.studio.server.ts', import.meta.url)
      ),
      '#studio-ssf-runtime-service-access': fileURLToPath(
        new URL('./src/lib/ssf-runtime-service-access.studio.server.ts', import.meta.url)
      ),
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      'react-dom/server': fileURLToPath(
        new URL('./src/lib/react-dom-server-compat.ts', import.meta.url)
      ),
      '@sva/routing/documentation': fileURLToPath(
        new URL('../../packages/routing/src/route-documentation.ts', import.meta.url)
      ),
      '@sva/routing/server': fileURLToPath(
        new URL('../../packages/routing/src/index.server.ts', import.meta.url)
      ),
      '@sva/routing/auth': fileURLToPath(
        new URL('../../packages/routing/src/auth.routes.ts', import.meta.url)
      ),
      '@sva/routing/route-search': fileURLToPath(
        new URL('../../packages/routing/src/route-search.ts', import.meta.url)
      ),
      '@sva/routing/guards': fileURLToPath(
        new URL('../../packages/routing/src/guards.ts', import.meta.url)
      ),
      '@sva/routing': fileURLToPath(
        new URL('../../packages/routing/src/index.ts', import.meta.url)
      ),
      '@sva/auth-runtime/server': fileURLToPath(
        new URL('../../packages/auth-runtime/src/server.ts', import.meta.url)
      ),
      '@sva/auth-runtime/plugin-server-host': fileURLToPath(
        new URL('../../packages/auth-runtime/src/plugin-server-host.ts', import.meta.url)
      ),
      '@sva/auth-runtime/routes': fileURLToPath(
        new URL('../../packages/auth-runtime/src/routes.ts', import.meta.url)
      ),
      '@sva/auth-runtime/runtime-routes': fileURLToPath(
        new URL('../../packages/auth-runtime/src/runtime-routes.ts', import.meta.url)
      ),
      '@sva/auth-runtime/runtime-health': fileURLToPath(
        new URL('../../packages/auth-runtime/src/runtime-health.ts', import.meta.url)
      ),
      '@sva/auth-runtime': fileURLToPath(
        new URL('../../packages/auth-runtime/src/index.ts', import.meta.url)
      ),
      '@sva/data-repositories/server': fileURLToPath(
        new URL('../../packages/data-repositories/src/server.ts', import.meta.url)
      ),
      '@sva/data-repositories': fileURLToPath(
        new URL('../../packages/data-repositories/src/index.ts', import.meta.url)
      ),
      '@sva/mail-runtime': fileURLToPath(
        new URL('../../packages/mail-runtime/src/index.ts', import.meta.url)
      ),
      '@sva/plugin-ssf/descriptor': fileURLToPath(
        new URL('../../packages/plugin-ssf/src/descriptor.ts', import.meta.url)
      ),
      '@sva/plugin-ssf/runtime': fileURLToPath(
        new URL('../../packages/plugin-ssf/src/runtime.ts', import.meta.url)
      ),
      '@sva/plugin-ssf/provisioning': fileURLToPath(
        new URL('../../packages/plugin-ssf/src/provisioning.ts', import.meta.url)
      ),
      '@sva/iam-admin/encryption': fileURLToPath(
        new URL('../../packages/iam-admin/src/encryption.ts', import.meta.url)
      ),
      '@sva/studio-module-iam/ssf': fileURLToPath(
        new URL('../../packages/studio-module-iam/src/ssf-module-iam-contract.ts', import.meta.url)
      ),
      '@sva/iam-admin': fileURLToPath(
        new URL('../../packages/iam-admin/src/index.ts', import.meta.url)
      ),
      '@sva/iam-core': fileURLToPath(
        new URL('../../packages/iam-core/src/index.ts', import.meta.url)
      ),
      '@sva/iam-governance/legal-text-html': fileURLToPath(
        new URL('../../packages/iam-governance/src/legal-text-html.ts', import.meta.url)
      ),
      '@sva/iam-governance/legal-text-sanitize-html': fileURLToPath(
        new URL('../../packages/iam-governance/src/legal-text-sanitize-html.ts', import.meta.url)
      ),
      '@sva/iam-governance/dsr-export-payload': fileURLToPath(
        new URL('../../packages/iam-governance/src/dsr-export-payload.ts', import.meta.url)
      ),
      '@sva/sva-mainserver/server': fileURLToPath(
        new URL('../../packages/sva-mainserver/src/index.server.ts', import.meta.url)
      ),
      '@sva/sva-mainserver/app-configuration': fileURLToPath(
        new URL('../../packages/sva-mainserver/src/app-configuration-contract.ts', import.meta.url)
      ),
      '@sva/sva-mainserver': fileURLToPath(
        new URL('../../packages/sva-mainserver/src/index.ts', import.meta.url)
      ),
      '@sva/instance-registry/http-contracts': fileURLToPath(
        new URL('../../packages/instance-registry/src/http-contracts.ts', import.meta.url)
      ),
      '@sva/instance-registry/http-guards': fileURLToPath(
        new URL('../../packages/instance-registry/src/http-guards.ts', import.meta.url)
      ),
      '@sva/instance-registry/http-instance-handlers': fileURLToPath(
        new URL('../../packages/instance-registry/src/http-instance-handlers.ts', import.meta.url)
      ),
      '@sva/instance-registry/http-mutation-handlers': fileURLToPath(
        new URL('../../packages/instance-registry/src/http-mutation-handlers.ts', import.meta.url)
      ),
      '@sva/instance-registry/provisioning-auth': fileURLToPath(
        new URL('../../packages/instance-registry/src/provisioning-auth.ts', import.meta.url)
      ),
      '@sva/instance-registry/provisioning-auth-state': fileURLToPath(
        new URL('../../packages/instance-registry/src/provisioning-auth-state.ts', import.meta.url)
      ),
      '@sva/instance-registry/provisioning-worker': fileURLToPath(
        new URL('../../packages/instance-registry/src/provisioning-worker.ts', import.meta.url)
      ),
      '@sva/instance-registry/runtime-wiring': fileURLToPath(
        new URL('../../packages/instance-registry/src/runtime-wiring.ts', import.meta.url)
      ),
      '@sva/instance-registry/service-keycloak': fileURLToPath(
        new URL('../../packages/instance-registry/src/service-keycloak.ts', import.meta.url)
      ),
      '@sva/instance-registry/service-keycloak-execution': fileURLToPath(
        new URL(
          '../../packages/instance-registry/src/service-keycloak-execution.ts',
          import.meta.url
        )
      ),
      '@sva/instance-registry/service-keycloak-execution-shared': fileURLToPath(
        new URL(
          '../../packages/instance-registry/src/service-keycloak-execution-shared.ts',
          import.meta.url
        )
      ),
      '@sva/instance-registry/service-types': fileURLToPath(
        new URL('../../packages/instance-registry/src/service-types.ts', import.meta.url)
      ),
      '@sva/instance-registry': fileURLToPath(
        new URL('../../packages/instance-registry/src/index.ts', import.meta.url)
      ),
      '@sva/media': fileURLToPath(new URL('../../packages/media/src/index.ts', import.meta.url)),
      '@sva/plugin-categories': fileURLToPath(
        new URL('../../packages/plugin-categories/src/index.ts', import.meta.url)
      ),
      '@sva/plugin-events': fileURLToPath(
        new URL('../../packages/plugin-events/src/index.ts', import.meta.url)
      ),
      '@sva/plugin-generic-items': fileURLToPath(
        new URL('../../packages/plugin-generic-items/src/index.ts', import.meta.url)
      ),
      '@sva/plugin-news': fileURLToPath(
        new URL('../../packages/plugin-news/src/index.ts', import.meta.url)
      ),
      '@sva/plugin-poi': fileURLToPath(
        new URL('../../packages/plugin-poi/src/index.ts', import.meta.url)
      ),
      '@sva/plugin-projects': fileURLToPath(
        new URL('../../packages/plugin-projects/src/index.ts', import.meta.url)
      ),
      '@sva/plugin-surveys/api': fileURLToPath(
        new URL('../../packages/plugin-surveys/src/surveys.api.ts', import.meta.url)
      ),
      '@sva/plugin-surveys': fileURLToPath(
        new URL('../../packages/plugin-surveys/src/index.ts', import.meta.url)
      ),
      '@sva/plugin-events/events.pages': fileURLToPath(
        new URL('../../packages/plugin-events/src/events.pages.tsx', import.meta.url)
      ),
      '@sva/plugin-poi/poi.pages': fileURLToPath(
        new URL('../../packages/plugin-poi/src/poi.pages.tsx', import.meta.url)
      ),
      '@sva/plugin-waste-management/waste-management.job-definitions': fileURLToPath(
        new URL(
          '../../packages/plugin-waste-management/src/waste-management.job-definitions.ts',
          import.meta.url
        )
      ),
      '@sva/plugin-waste-management': fileURLToPath(
        new URL('../../packages/plugin-waste-management/src/index.ts', import.meta.url)
      ),
      '@sva/plugin-sdk/app-translations': fileURLToPath(
        new URL('../../packages/plugin-sdk/src/app-translations.ts', import.meta.url)
      ),
      '@sva/plugin-app-translations': fileURLToPath(
        new URL('../../packages/plugin-app-translations/src/index.ts', import.meta.url)
      ),
      '@sva/plugin-sdk/route-documentation': fileURLToPath(
        new URL('../../packages/plugin-sdk/src/route-documentation.ts', import.meta.url)
      ),
      '@sva/plugin-sdk/content-media': fileURLToPath(
        new URL(
          '../../packages/plugin-sdk/src/content-media-contracts-public-api.ts',
          import.meta.url
        )
      ),
      '@sva/plugin-sdk/plugin-translations': fileURLToPath(
        new URL('../../packages/plugin-sdk/src/plugin-translations.ts', import.meta.url)
      ),
      '@sva/plugin-sdk/studio-table-events': fileURLToPath(
        new URL('../../packages/plugin-sdk/src/studio-table-events.ts', import.meta.url)
      ),
      '@sva/plugin-sdk/temporal': fileURLToPath(
        new URL('../../packages/plugin-sdk/src/temporal.ts', import.meta.url)
      ),
      '@sva/plugin-sdk': fileURLToPath(
        new URL('../../packages/plugin-sdk/src/index.ts', import.meta.url)
      ),
      '@sva/studio-module-iam': fileURLToPath(
        new URL('../../packages/studio-module-iam/src/index.ts', import.meta.url)
      ),
      '@sva/studio-ui-react/tabler-icon-catalog': fileURLToPath(
        new URL('../../packages/studio-ui-react/src/tabler-icon-catalog.ts', import.meta.url)
      ),
      '@sva/studio-ui-react': fileURLToPath(
        new URL('../../packages/studio-ui-react/src/index.ts', import.meta.url)
      ),
      '@sva/server-runtime': fileURLToPath(
        new URL('../../packages/server-runtime/src/index.ts', import.meta.url)
      ),
      '@sva/monitoring-client/server': fileURLToPath(
        new URL('../../packages/monitoring-client/src/server.ts', import.meta.url)
      ),
      '@sva/monitoring-client/logger-provider.server': fileURLToPath(
        new URL('../../packages/monitoring-client/src/logger-provider.server.ts', import.meta.url)
      ),
      '@sva/monitoring-client/logging': fileURLToPath(
        new URL('../../packages/monitoring-client/src/logging.ts', import.meta.url)
      ),
      '@sva/monitoring-client': fileURLToPath(
        new URL('../../packages/monitoring-client/src/index.ts', import.meta.url)
      ),
      '@sva/waste-management-runtime/repositories': fileURLToPath(
        new URL('../../packages/waste-management-runtime/src/repositories.ts', import.meta.url)
      ),
      '@sva/waste-management-runtime/server': fileURLToPath(
        new URL('../../packages/waste-management-runtime/src/server.ts', import.meta.url)
      ),
      '@sva/waste-management-contracts/job-definitions': fileURLToPath(
        new URL('../../packages/waste-management-contracts/src/job-definitions.ts', import.meta.url)
      ),
      '@sva/waste-management-contracts/unsubscribe-token': fileURLToPath(
        new URL(
          '../../packages/waste-management-contracts/src/unsubscribe-token.server.ts',
          import.meta.url
        )
      ),
      '@sva/waste-management-contracts': fileURLToPath(
        new URL('../../packages/waste-management-contracts/src/index.ts', import.meta.url)
      ),
      '@sva/core/rich-text-html-policy': fileURLToPath(
        new URL('../../packages/core/src/rich-text-html-policy.ts', import.meta.url)
      ),
      '@sva/core/rich-text-html': fileURLToPath(
        new URL('../../packages/core/src/rich-text-html.ts', import.meta.url)
      ),
      '@sva/core/security': fileURLToPath(
        new URL('../../packages/core/src/security/index.ts', import.meta.url)
      ),
      '@sva/core': fileURLToPath(new URL('../../packages/core/src/index.ts', import.meta.url)),
      '@sva/waste-management-runtime': fileURLToPath(
        new URL('../../packages/waste-management-runtime/src/index.ts', import.meta.url)
      ),
    },
  },
  test: {
    name: 'sva-studio-react',
    // Apply the existing workspace peer aliases inside the installed plugin as well.
    server: { deps: { inline: ['@sva/plugin-application-workspace'] } },
    environment: 'happy-dom',
    // Only real third-party calendar code is prebundled. Vitest keeps
    // discovery disabled, so workspace source remains visible to coverage.
    deps: {
      optimizer: {
        client: {
          enabled: true,
          include: [
            '@sva/studio-ui-react > react-day-picker',
            '@sva/studio-ui-react > react-day-picker/locale/de',
            '@sva/studio-ui-react > react-day-picker/locale/en-GB',
            '@sva/studio-ui-react > react-day-picker/locale/en-US',
          ],
        },
      },
    },
    setupFiles: [studioMswSetupFile],
    // Serielle Ausführung reduziert Flakes in der UI-Testumgebung und stabilisiert affected-Läufe.
    pool: 'threads',
    fileParallelism: false,
    maxWorkers: 1,
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'json-summary', 'lcov'],
      reportsDirectory: './coverage',
    },
  },
});
