import { defineConfig, type Plugin } from 'vite';
import { devtools } from '@tanstack/devtools-vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react';
import { codecovRollupPlugin } from '@codecov/rollup-plugin';
import { nitro } from 'nitro/vite';
import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { instrument } from 'oxc-coverage-instrument';
import { mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import {
  createInstalledPluginInputsPlugin,
  createModulePublicCodePlugin,
  createSelectedWorkspacePluginInputsPlugin,
} from './plugin-installed-inputs.vite.js';
import {
  resolveStudioDistribution,
  resolveStudioPluginIds,
} from './src/lib/studio-distribution.js';
import { parsePluginCatalogConfig } from './src/lib/plugin-catalog-config.js';
import rawPluginCatalog from './plugin-catalog.json';

const normalizeDirectory = (url: URL) => fileURLToPath(url).replace(/[\\/]$/, '');
const resolveAppPath = (relativePath: string) =>
  fileURLToPath(new URL(relativePath, import.meta.url));

const appRoot = normalizeDirectory(new URL('./', import.meta.url));
const workspaceRoot = normalizeDirectory(new URL('../../', import.meta.url));
const chunkProvenanceRoot = join(appRoot, '.generated', 'chunk-provenance');
const chunkProvenanceEnvironments = ['client', 'ssr', 'nitro'] as const;
const chunkProvenancePlugin = (): Plugin => ({
  name: 'studio-chunk-provenance',
  generateBundle(_options: unknown, bundle: Record<string, unknown>) {
    const environment = this.environment.name;
    if (!chunkProvenanceEnvironments.some((name) => name === environment)) return;
    mkdirSync(chunkProvenanceRoot, { recursive: true });
    const outputs = Object.values(bundle);
    const chunks = outputs
      .filter(
        (
          output
        ): output is {
          type: 'chunk';
          fileName: string;
          name: string;
          modules: Record<string, unknown>;
          facadeModuleId: string | null;
        } =>
          typeof output === 'object' &&
          output !== null &&
          'type' in output &&
          output.type === 'chunk'
      )
      .map((chunk) => ({
        fileName: chunk.fileName,
        modules: Object.entries(chunk.modules)
          .filter(
            ([, info]) =>
              typeof info === 'object' &&
              info !== null &&
              'renderedLength' in info &&
              typeof info.renderedLength === 'number' &&
              info.renderedLength > 0
          )
          .map(([id]) => id),
      }));
    const workerChunks = outputs.filter(
      (
        output
      ): output is {
        type: 'chunk';
        name: string;
        modules: Record<string, unknown>;
        facadeModuleId: string;
      } =>
        typeof output === 'object' &&
        output !== null &&
        'type' in output &&
        output.type === 'chunk' &&
        'facadeModuleId' in output &&
        typeof output.facadeModuleId === 'string' &&
        output.facadeModuleId.endsWith('?worker&url')
    );
    for (const output of outputs) {
      if (
        typeof output !== 'object' ||
        output === null ||
        !('type' in output) ||
        output.type !== 'asset' ||
        !('fileName' in output) ||
        typeof output.fileName !== 'string' ||
        !output.fileName.endsWith('.js')
      )
        continue;
      const fileName = output.fileName;
      const owners = workerChunks.filter((chunk) => fileName.startsWith(`assets/${chunk.name}-`));
      if (owners.length !== 1) throw new Error(`chunk_provenance_worker_owner_missing:${fileName}`);
      chunks.push({ fileName, modules: [owners[0].facadeModuleId] });
    }
    writeFileSync(join(chunkProvenanceRoot, `${environment}.json`), JSON.stringify(chunks));
  },
});
const fallowBrowserCoveragePlugin = (): Plugin => ({
  name: 'fallow-browser-coverage',
  apply: 'build',
  enforce: 'post',
  transform(code, id) {
    if (this.environment.name !== 'client') return;
    const file = id.split('?')[0];
    if (
      !/\.[cm]?[jt]sx?$/.test(file) ||
      !(
        file.startsWith(join(appRoot, 'src') + '/') ||
        file.startsWith(join(workspaceRoot, 'packages') + '/')
      ) ||
      /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(file)
    )
      return;
    const result = instrument(code, file, { sourceMap: true });
    return {
      code: result.code,
      map: result.sourceMap ? JSON.parse(result.sourceMap) : undefined,
    };
  },
});
for (const environment of chunkProvenanceEnvironments) {
  rmSync(join(chunkProvenanceRoot, `${environment}.json`), { force: true });
}
const tanstackRouterBasepath = '/';
const tanstackServerFnBase = '/_server';
const tanstackServerFnTransportBase = `${tanstackServerFnBase}/`;
const tanstackServerEntry = 'server.ts';
const codecovEnabled = process.env.CODECOV_TOKEN !== undefined;
const tanstackDevtoolsEnabled =
  process.env.VITE_ENABLE_TANSTACK_DEVTOOLS === 'true' &&
  process.env.CI !== 'true' &&
  process.env.PLAYWRIGHT_TEST !== 'true';
const configuredParentDomain = process.env.SVA_PARENT_DOMAIN?.trim().toLowerCase();
const configuredDevHost = process.env.HOST?.trim();
const studioDistribution = (() => {
  return resolveStudioDistribution(
    process.env.SVA_STUDIO_DISTRIBUTION,
    process.env.SVA_STUDIO_PLUGIN_IDS
  );
})();
const pluginCatalog = parsePluginCatalogConfig(rawPluginCatalog);
const studioPluginIds = resolveStudioPluginIds(
  studioDistribution,
  process.env.SVA_STUDIO_PLUGIN_IDS,
  pluginCatalog
    .filter((entry) => entry.sourceType === 'workspace' && entry.enabled)
    .map((entry) => entry.pluginId)
);
process.env.VITE_SVA_STUDIO_DISTRIBUTION = studioDistribution;
process.env.VITE_SVA_STUDIO_PLUGIN_IDS =
  studioDistribution === 'custom' ? studioPluginIds.join(',') : '';
const allowedHosts = [
  'localhost',
  '127.0.0.1',
  '.localhost',
  ...(configuredParentDomain ? [configuredParentDomain, `.${configuredParentDomain}`] : []),
];

const tanstackStartClientEnvCompatPlugin = () => ({
  name: 'tanstack-start-client-env-compat',
  enforce: 'pre' as const,
  transform(code: string, id: string) {
    if (!id.includes('@tanstack/start-client-core')) {
      return null;
    }

    if (
      !code.includes('process.env.TSS_SERVER_FN_BASE') &&
      !code.includes('process.env.TSS_ROUTER_BASEPATH')
    ) {
      return null;
    }

    return {
      code: code
        .replaceAll('process.env.TSS_SERVER_FN_BASE', JSON.stringify(tanstackServerFnTransportBase))
        .replaceAll('process.env.TSS_ROUTER_BASEPATH', JSON.stringify(tanstackRouterBasepath)),
      map: null,
    };
  },
});

// Nx starts the Vite process from the workspace root, but TanStack Start
// resolves framework dependencies from process.cwd() during dev-server setup.
// Align the process cwd with the app root so the virtual client/server entries
// can resolve React and @tanstack/react-start consistently.
if (process.cwd() !== appRoot) {
  process.chdir(appRoot);
}

const config = defineConfig({
  root: appRoot,
  css: {
    // Keep Vite on the Tailwind Vite plugin path instead of loading postcss.config.cjs.
    postcss: {},
  },
  oxc: {
    jsx: {
      runtime: 'automatic',
      importSource: 'react',
      development: false,
      refresh: false,
    },
  },
  server: {
    host: configuredDevHost || '127.0.0.1',
    // Disable HMR in this TanStack Start SSR setup to avoid React preamble runtime crashes.
    hmr: false,
    allowedHosts,
    fs: {
      // Nx restricts dev-server access to the app root. TanStack Start resolves
      // its virtual client/server entries into workspace-level pnpm store paths.
      allow: [workspaceRoot, appRoot],
    },
  },
  resolve: {
    tsconfigPaths: true,
    alias: {
      '#studio-app-route-bindings': resolveAppPath(
        studioDistribution === 'ssf' ||
          (studioDistribution === 'custom' && studioPluginIds.every((id) => id === 'ssf'))
          ? './src/routing/app-route-bindings.ssf.tsx'
          : './src/routing/app-route-bindings.tsx'
      ),
      '#studio-plugin-auth-composition': resolveAppPath(
        studioDistribution === 'ssf' ||
          (studioDistribution === 'custom' && studioPluginIds.includes('ssf'))
          ? './src/lib/plugin-auth-composition.ssf.server.ts'
          : './src/lib/plugin-auth-composition.studio.server.ts'
      ),
      '#studio-plugin-client-inputs':
        studioDistribution === 'custom'
          ? 'virtual:studio-selected-plugin-client'
          : resolveAppPath(
              studioDistribution === 'ssf'
                ? './src/lib/plugin-client-inputs.ssf.ts'
                : './src/lib/plugin-client-inputs.studio.ts'
            ),
      '#studio-plugin-catalog-inputs':
        studioDistribution === 'custom'
          ? 'virtual:studio-selected-plugin-catalog'
          : resolveAppPath(
              studioDistribution === 'ssf'
                ? './src/lib/plugin-catalog-inputs.ssf.ts'
                : './src/lib/plugin-catalog-inputs.studio.ts'
            ),
      '#studio-mainserver-generic-type-inputs':
        studioDistribution === 'custom'
          ? 'virtual:studio-selected-plugin-ownership'
          : resolveAppPath(
              studioDistribution === 'ssf'
                ? './src/lib/mainserver-generic-type-inputs.ssf.server.ts'
                : './src/lib/mainserver-generic-type-inputs.studio.server.ts'
            ),
      '#studio-module-iam-inputs': resolveAppPath(
        studioDistribution === 'ssf'
          ? './src/lib/module-iam-inputs.ssf.ts'
          : './src/lib/module-iam-inputs.studio.ts'
      ),
      '#studio-plugin-operation-runtime': resolveAppPath(
        studioDistribution === 'ssf'
          ? './src/lib/plugin-operation-runtime.ssf.server.ts'
          : './src/lib/plugin-operation-runtime.server.ts'
      ),
      '#studio-plugin-operation-inputs':
        studioDistribution === 'custom'
          ? 'virtual:studio-selected-plugin-jobs'
          : resolveAppPath('./src/lib/plugin-operation-inputs.studio.server.ts'),
      '#studio-plugin-runtime-factories':
        studioDistribution === 'custom'
          ? 'virtual:studio-selected-plugin-runtime-factories'
          : 'virtual:studio-empty-plugin-runtime-factories',
      '#studio-plugin-server-inputs':
        studioDistribution === 'custom'
          ? 'virtual:studio-selected-plugin-server'
          : resolveAppPath(
              studioDistribution === 'ssf'
                ? './src/lib/plugin-server-inputs.ssf.server.ts'
                : './src/lib/plugin-server-inputs.studio.server.ts'
            ),
      '#studio-ssf-runtime-service-access': resolveAppPath(
        studioDistribution === 'ssf' ||
          (studioDistribution === 'custom' && studioPluginIds.includes('ssf'))
          ? './src/lib/ssf-runtime-service-access.ssf.server.ts'
          : './src/lib/ssf-runtime-service-access.studio.server.ts'
      ),
      '#studio-ssf-admin-login-directory': resolveAppPath(
        studioDistribution === 'ssf' ||
          (studioDistribution === 'custom' && studioPluginIds.includes('ssf'))
          ? './src/lib/ssf-admin-login-directory.server.ts'
          : './src/lib/ssf-admin-login-directory.excluded.server.ts'
      ),
      '@': resolveAppPath('./src'),
      // React 19 + Vite resolves react-dom/server -> server.browser (no default export).
      // TanStack router imports a default export here, so provide a compat shim.
      'react-dom/server': resolveAppPath('./src/lib/react-dom-server-compat.ts'),
      // Force the ESM builds here. The CommonJS variants pull tslib through a broken SSR interop path.
      'react-remove-scroll': resolveAppPath(
        '../../node_modules/.pnpm/node_modules/react-remove-scroll/dist/es2015'
      ),
      'react-remove-scroll-bar': resolveAppPath(
        '../../node_modules/.pnpm/node_modules/react-remove-scroll-bar/dist/es2015'
      ),
      'react-style-singleton': resolveAppPath(
        '../../node_modules/.pnpm/node_modules/react-style-singleton/dist/es2015'
      ),
      tslib: createRequire(
        realpathSync(
          resolveAppPath('../../node_modules/.pnpm/node_modules/react-remove-scroll/package.json')
        )
      ).resolve('tslib/tslib.es6.mjs'),
      'use-callback-ref': resolveAppPath(
        '../../node_modules/.pnpm/node_modules/use-callback-ref/dist/es2015'
      ),
      // Workspace package subpath exports direkt auf Source files mappen (für Dev-SSR)
      '@sva/routing/documentation': resolveAppPath(
        '../../packages/routing/src/route-documentation.ts'
      ),
      '@sva/routing/server': resolveAppPath('../../packages/routing/src/index.server.ts'),
      '@sva/routing/auth': resolveAppPath('../../packages/routing/src/auth.routes.ts'),
      '@sva/routing/route-search': resolveAppPath('../../packages/routing/src/route-search.ts'),
      '@sva/routing/guards': resolveAppPath('../../packages/routing/src/guards.ts'),
      '@sva/routing': resolveAppPath('../../packages/routing/src/index.ts'),
      '@sva/auth-runtime/server': resolveAppPath('../../packages/auth-runtime/src/server.ts'),
      '@sva/auth-runtime/plugin-server-host': resolveAppPath(
        '../../packages/auth-runtime/src/plugin-server-host.ts'
      ),
      '@sva/auth-runtime/routes': resolveAppPath('../../packages/auth-runtime/src/routes.ts'),
      '@sva/auth-runtime/runtime-routes': resolveAppPath(
        '../../packages/auth-runtime/src/runtime-routes.ts'
      ),
      '@sva/auth-runtime/runtime-health': resolveAppPath(
        '../../packages/auth-runtime/src/runtime-health.ts'
      ),
      '@sva/auth-runtime': resolveAppPath('../../packages/auth-runtime/src/index.ts'),
      '@sva/data/server': resolveAppPath('../../packages/data/src/server.ts'),
      '@sva/data': resolveAppPath('../../packages/data/src/index.ts'),
      '@sva/data-client': resolveAppPath('../../packages/data-client/src/index.ts'),
      '@sva/data-repositories/server': resolveAppPath(
        '../../packages/data-repositories/src/server.ts'
      ),
      '@sva/data-repositories': resolveAppPath('../../packages/data-repositories/src/index.ts'),
      '@sva/mail-runtime': resolveAppPath('../../packages/mail-runtime/src/index.ts'),
      '@sva/plugin-ssf/runtime': resolveAppPath('../../packages/plugin-ssf/src/runtime.ts'),
      '@sva/plugin-ssf/provisioning': resolveAppPath(
        '../../packages/plugin-ssf/src/provisioning.ts'
      ),
      '@sva/iam-admin/encryption': resolveAppPath('../../packages/iam-admin/src/encryption.ts'),
      '@sva/studio-module-iam/ssf': resolveAppPath(
        '../../packages/studio-module-iam/src/ssf-module-iam-contract.ts'
      ),
      '@sva/iam-admin': resolveAppPath('../../packages/iam-admin/src/index.ts'),
      '@sva/iam-core': resolveAppPath('../../packages/iam-core/src/index.ts'),
      '@sva/iam-governance/read-models-internal': resolveAppPath(
        '../../packages/iam-governance/src/read-models-internal.ts'
      ),
      '@sva/iam-governance/dsr-read-models-internal': resolveAppPath(
        '../../packages/iam-governance/src/dsr-read-models-internal.ts'
      ),
      '@sva/iam-governance/dsr-export-flows': resolveAppPath(
        '../../packages/iam-governance/src/dsr-export-flows.ts'
      ),
      '@sva/iam-governance/dsr-export-payload': resolveAppPath(
        '../../packages/iam-governance/src/dsr-export-payload.ts'
      ),
      '@sva/iam-governance/dsr-export-status': resolveAppPath(
        '../../packages/iam-governance/src/dsr-export-status.ts'
      ),
      '@sva/iam-governance/dsr-maintenance': resolveAppPath(
        '../../packages/iam-governance/src/dsr-maintenance.ts'
      ),
      '@sva/iam-governance/dsr-persistence': resolveAppPath(
        '../../packages/iam-governance/src/dsr-persistence.ts'
      ),
      '@sva/iam-governance/legal-text-repository-shared': resolveAppPath(
        '../../packages/iam-governance/src/legal-text-repository-shared.ts'
      ),
      '@sva/iam-governance/legal-text-repository': resolveAppPath(
        '../../packages/iam-governance/src/legal-text-repository.ts'
      ),
      '@sva/iam-governance/legal-text-html': resolveAppPath(
        '../../packages/iam-governance/src/legal-text-html.ts'
      ),
      '@sva/iam-governance/legal-text-sanitize-html': resolveAppPath(
        '../../packages/iam-governance/src/legal-text-sanitize-html.ts'
      ),
      '@sva/iam-governance/legal-text-mutation-handlers': resolveAppPath(
        '../../packages/iam-governance/src/legal-text-mutation-handlers.ts'
      ),
      '@sva/iam-governance/legal-text-http-handlers': resolveAppPath(
        '../../packages/iam-governance/src/legal-text-http-handlers.ts'
      ),
      '@sva/iam-governance/legal-text-request-context': resolveAppPath(
        '../../packages/iam-governance/src/legal-text-request-context.ts'
      ),
      '@sva/iam-governance/governance-compliance-export': resolveAppPath(
        '../../packages/iam-governance/src/governance-compliance-export.ts'
      ),
      '@sva/iam-governance/governance-workflow-executor': resolveAppPath(
        '../../packages/iam-governance/src/governance-workflow-executor.ts'
      ),
      '@sva/iam-governance/governance-workflow-policy': resolveAppPath(
        '../../packages/iam-governance/src/governance-workflow-policy.ts'
      ),
      '@sva/iam-governance': resolveAppPath('../../packages/iam-governance/src/index.ts'),
      '@sva/instance-registry/http-contracts': resolveAppPath(
        '../../packages/instance-registry/src/http-contracts.ts'
      ),
      '@sva/instance-registry/http-guards': resolveAppPath(
        '../../packages/instance-registry/src/http-guards.ts'
      ),
      '@sva/instance-registry/http-instance-handlers': resolveAppPath(
        '../../packages/instance-registry/src/http-instance-handlers.ts'
      ),
      '@sva/instance-registry/http-keycloak-handlers': resolveAppPath(
        '../../packages/instance-registry/src/http-keycloak-handlers.ts'
      ),
      '@sva/instance-registry/http-mutation-handlers': resolveAppPath(
        '../../packages/instance-registry/src/http-mutation-handlers.ts'
      ),
      '@sva/instance-registry/keycloak-types': resolveAppPath(
        '../../packages/instance-registry/src/keycloak-types.ts'
      ),
      '@sva/instance-registry/provisioning-auth': resolveAppPath(
        '../../packages/instance-registry/src/provisioning-auth.ts'
      ),
      '@sva/instance-registry/provisioning-auth-state': resolveAppPath(
        '../../packages/instance-registry/src/provisioning-auth-state.ts'
      ),
      '@sva/instance-registry/provisioning-worker': resolveAppPath(
        '../../packages/instance-registry/src/provisioning-worker.ts'
      ),
      '@sva/instance-registry/runtime-resolution': resolveAppPath(
        '../../packages/instance-registry/src/runtime-resolution.ts'
      ),
      '@sva/instance-registry/runtime-wiring': resolveAppPath(
        '../../packages/instance-registry/src/runtime-wiring.ts'
      ),
      '@sva/instance-registry/service': resolveAppPath(
        '../../packages/instance-registry/src/service.ts'
      ),
      '@sva/instance-registry/service-detail': resolveAppPath(
        '../../packages/instance-registry/src/service-detail.ts'
      ),
      '@sva/instance-registry/service-keycloak': resolveAppPath(
        '../../packages/instance-registry/src/service-keycloak.ts'
      ),
      '@sva/instance-registry/service-keycloak-execution': resolveAppPath(
        '../../packages/instance-registry/src/service-keycloak-execution.ts'
      ),
      '@sva/instance-registry/service-keycloak-execution-shared': resolveAppPath(
        '../../packages/instance-registry/src/service-keycloak-execution-shared.ts'
      ),
      '@sva/instance-registry/service-types': resolveAppPath(
        '../../packages/instance-registry/src/service-types.ts'
      ),
      '@sva/instance-registry': resolveAppPath('../../packages/instance-registry/src/index.ts'),
      '@sva/sva-mainserver/server': resolveAppPath(
        '../../packages/sva-mainserver/src/index.server.ts'
      ),
      '@sva/sva-mainserver/app-configuration': resolveAppPath(
        '../../packages/sva-mainserver/src/app-configuration-contract.ts'
      ),
      '@sva/sva-mainserver': resolveAppPath('../../packages/sva-mainserver/src/index.ts'),
      '@sva/plugin-waste-management/waste-management.job-definitions': resolveAppPath(
        '../../packages/plugin-waste-management/src/waste-management.job-definitions.ts'
      ),
      '@sva/media': resolveAppPath('../../packages/media/src/index.ts'),
      '@sva/plugin-app-translations': resolveAppPath(
        '../../packages/plugin-app-translations/src/index.ts'
      ),
      '@sva/plugin-categories': resolveAppPath('../../packages/plugin-categories/src/index.ts'),
      '@sva/plugin-events': resolveAppPath('../../packages/plugin-events/src/index.ts'),
      '@sva/plugin-news': resolveAppPath('../../packages/plugin-news/src/index.ts'),
      '@sva/plugin-poi': resolveAppPath('../../packages/plugin-poi/src/index.ts'),
      '@sva/plugin-surveys/api': resolveAppPath('../../packages/plugin-surveys/src/surveys.api.ts'),
      '@sva/plugin-surveys': resolveAppPath('../../packages/plugin-surveys/src/index.ts'),
      '@sva/plugin-waste-management': resolveAppPath(
        '../../packages/plugin-waste-management/src/index.ts'
      ),
      '@sva/plugin-sdk/app-translations': resolveAppPath(
        '../../packages/plugin-sdk/src/app-translations.ts'
      ),
      '@sva/plugin-sdk/route-documentation': resolveAppPath(
        '../../packages/plugin-sdk/src/route-documentation.ts'
      ),
      '@sva/plugin-sdk/content-media': resolveAppPath(
        '../../packages/plugin-sdk/src/content-media-contracts-public-api.ts'
      ),
      '@sva/plugin-sdk/plugin-translations': resolveAppPath(
        '../../packages/plugin-sdk/src/plugin-translations.ts'
      ),
      '@sva/plugin-sdk/studio-table-events': resolveAppPath(
        '../../packages/plugin-sdk/src/studio-table-events.ts'
      ),
      '@sva/plugin-sdk/temporal': resolveAppPath('../../packages/plugin-sdk/src/temporal.ts'),
      '@sva/plugin-sdk': resolveAppPath('../../packages/plugin-sdk/src/index.ts'),
      '@sva/plugin-events/events.pages': resolveAppPath(
        '../../packages/plugin-events/src/events.pages.tsx'
      ),
      '@sva/plugin-poi/poi.pages': resolveAppPath('../../packages/plugin-poi/src/poi.pages.tsx'),
      '@sva/studio-module-iam': resolveAppPath('../../packages/studio-module-iam/src/index.ts'),
      '@sva/studio-ui-react/tabler-icon-catalog': resolveAppPath(
        '../../packages/studio-ui-react/src/tabler-icon-catalog.ts'
      ),
      '@sva/studio-ui-react': resolveAppPath('../../packages/studio-ui-react/src/index.ts'),
      '@sva/server-runtime': resolveAppPath('../../packages/server-runtime/src/index.ts'),
      '@sva/monitoring-client/server': resolveAppPath(
        '../../packages/monitoring-client/src/server.ts'
      ),
      '@sva/monitoring-client/logger-provider.server': resolveAppPath(
        '../../packages/monitoring-client/src/logger-provider.server.ts'
      ),
      '@sva/monitoring-client/logging': resolveAppPath(
        '../../packages/monitoring-client/src/logging.ts'
      ),
      '@sva/monitoring-client': resolveAppPath('../../packages/monitoring-client/src/index.ts'),
      '@sva/waste-management-runtime/repositories': resolveAppPath(
        '../../packages/waste-management-runtime/src/repositories.ts'
      ),
      '@sva/waste-management-runtime/server': resolveAppPath(
        '../../packages/waste-management-runtime/src/server.ts'
      ),
      '@sva/waste-management-contracts/job-definitions': resolveAppPath(
        '../../packages/waste-management-contracts/src/job-definitions.ts'
      ),
      '@sva/waste-management-contracts/unsubscribe-token': resolveAppPath(
        '../../packages/waste-management-contracts/src/unsubscribe-token.server.ts'
      ),
      '@sva/waste-management-contracts': resolveAppPath(
        '../../packages/waste-management-contracts/src/index.ts'
      ),
      '@sva/core/rich-text-html-policy': resolveAppPath(
        '../../packages/core/src/rich-text-html-policy.ts'
      ),
      '@sva/core/rich-text-html': resolveAppPath('../../packages/core/src/rich-text-html.ts'),
      '@sva/core/security': resolveAppPath('../../packages/core/src/security/index.ts'),
      '@sva/core': resolveAppPath('../../packages/core/src/index.ts'),
      '@sva/waste-management-runtime': resolveAppPath(
        '../../packages/waste-management-runtime/src/index.ts'
      ),
    },
  },
  ssr: {
    // Workspace packages müssen in Dev-SSR transpiliert werden, weil Vite package.json exports nicht korrekt auflöst
    noExternal: [
      '@sva/auth-runtime',
      '@sva/data-repositories',
      '@sva/mail-runtime',
      '@sva/iam-admin',
      '@sva/iam-core',
      '@sva/iam-governance',
      '@sva/instance-registry',
      '@sva/media',
      '@sva/plugin-waste-management',
      '@sva/plugin-surveys',
      '@sva/waste-management-runtime',
      '@sva/studio-module-iam',
      '@sva/routing',
      '@sva/studio-ui-react',
      '@sva/sva-mainserver',
      '@sva/core',
      '@sva/monitoring-client',
      '@sva/server-runtime',
    ],
  },
  build: {
    rolldownOptions: {
      // Server-Entries und ihr Autorisierungshost müssen dieselbe Package-Instanz
      // verwenden; ein gebündelter Host würde die Dispatcher-Freigaben verlieren.
      external: [
        /^node:/,
        /^(async_hooks|crypto|fs|path|net|tls|events|stream|util|os|http|https|dns|url)$/,
        /^@sva\/.+\/server$/,
        '@sva/auth-runtime/plugin-server-host',
        /^jiti(?:\/.+)?$/,
        /^@tailwindcss\/node$/,
        /^@tailwindcss\/oxide(?:-.+)?$/,
        /^@tailwindcss\/postcss$/,
        /^@tailwindcss\/vite$/,
      ],
      plugins: codecovEnabled
        ? [
            codecovRollupPlugin({
              enableBundleAnalysis: true,
              bundleName: 'sva-studio-react',
              uploadToken: process.env.CODECOV_TOKEN,
            }),
          ]
        : [],
    },
  },
  plugins: [
    createInstalledPluginInputsPlugin(appRoot, studioDistribution, studioPluginIds),
    createModulePublicCodePlugin(appRoot, studioDistribution, studioPluginIds),
    ...(studioDistribution === 'custom'
      ? [createSelectedWorkspacePluginInputsPlugin(appRoot, studioPluginIds)]
      : []),
    fallowBrowserCoveragePlugin(),
    chunkProvenancePlugin(),
    tanstackStartClientEnvCompatPlugin(),
    ...(tanstackDevtoolsEnabled ? [devtools()] : []),
    tailwindcss(),
    tanstackStart({
      router: {
        routeFileIgnorePattern:
          '^(?:use-user-(?:edit|list)-controller|user-(?:assignment-options|edit-model|list-model)(?:\\.test)?)\\.tsx?$',
      },
      server: {
        entry: tanstackServerEntry,
      },
      serverFns: {
        base: tanstackServerFnBase,
      },
    }),
    nitro(),
    viteReact(),
  ],
});

export default config;
