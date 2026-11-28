import { createHash } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { PluginManifest } from '@sva/plugin-sdk';
import { studioHostModuleIamContracts } from '@sva/studio-module-iam';
import {
  createStudioPluginCatalogReport,
  getWorkspacePluginDescriptorCandidates,
} from '../../apps/sva-studio-react/src/lib/plugin-catalog-loader.js';
import { appAdminResources } from '../../apps/sva-studio-react/src/routing/admin-resources.js';
import {
  fingerprintInstalledPluginSources,
  resolveInstalledPluginSources,
} from '../../apps/sva-studio-react/plugin-installed-inputs.sources.js';
import {
  isInstalledPluginCatalogEntry,
  parsePluginCatalogConfig,
} from '../../apps/sva-studio-react/src/lib/plugin-catalog-config.js';
import rawPluginCatalog from '../../apps/sva-studio-react/plugin-catalog.json';
import {
  resolveStudioArtifactSelection,
  resolveStudioDistribution,
  type StudioDistribution,
} from '../../apps/sva-studio-react/src/lib/studio-distribution.js';
import { writeChunkProvenance } from './studio-chunk-provenance.js';

const pluginCatalog = parsePluginCatalogConfig(rawPluginCatalog);
const [command, target, distributionInput] = process.argv.slice(2);
const distribution = resolveStudioDistribution(
  distributionInput,
  process.env.SVA_STUDIO_PLUGIN_IDS
);
const { pluginIds, excludedWorkspacePackages } = resolveStudioArtifactSelection(
  pluginCatalog,
  distribution,
  process.env.SVA_STUDIO_PLUGIN_IDS
);

const pluginSetFingerprint = (pluginIds: readonly string[]): string =>
  createHash('sha256').update(JSON.stringify(pluginIds)).digest('hex');

const removePath = (path: string): void => {
  if (lstatSync(path, { throwIfNoEntry: false })) rmSync(path, { force: true, recursive: true });
};

const removeDeployedPackage = (deployRoot: string, packageName: string): void => {
  const nodeModules = join(deployRoot, 'node_modules');
  removePath(join(nodeModules, packageName));

  const pnpmStore = join(nodeModules, '.pnpm');
  if (!existsSync(pnpmStore)) return;
  for (const entry of readdirSync(pnpmStore, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    removePath(join(pnpmStore, entry.name, 'node_modules', packageName));
  }
};

const assertDirectory = (path: string): void => {
  if (!existsSync(path) || !lstatSync(path).isDirectory()) {
    throw new Error(`distribution_artifact_directory_missing:${path}`);
  }
};

const createProvisioningSnapshot = async (selectedPluginIds: readonly string[]) => {
  const workspaceRoot = resolve(dirname(process.argv[1]!), '../..');
  const report = await createStudioPluginCatalogReport({
    catalogConfig: pluginCatalog.filter(
      ({ sourceType, pluginId }) =>
        sourceType === 'workspace' && selectedPluginIds.includes(pluginId)
    ) as Parameters<typeof createStudioPluginCatalogReport>[0]['catalogConfig'],
    resolveManifest: (entry) =>
      JSON.parse(
        readFileSync(join(workspaceRoot, entry.sourceRef, 'plugin.manifest.json'), 'utf8')
      ) as PluginManifest,
    resolvePluginModule: async (entry, manifest) => {
      for (const candidate of getWorkspacePluginDescriptorCandidates(manifest)) {
        const path = join(workspaceRoot, entry.sourceRef, candidate);
        if (existsSync(path)) return import(pathToFileURL(path).href);
      }
      return undefined;
    },
    adminResources: appAdminResources,
  });
  if (report.activeCatalog.length !== selectedPluginIds.length || report.issues.length > 0) {
    throw new Error(
      `custom_plugin_catalog_rejected:${report.issues.map(({ code }) => code).join(',')}`
    );
  }
  const { snapshot } = report;
  return {
    activationPolicies: snapshot.tenantActivationPolicySnapshot,
    moduleIamContracts: [
      ...snapshot.registry.pluginModuleIamContracts,
      ...studioHostModuleIamContracts,
    ],
    tenantLifecycles: snapshot.registry.tenantLifecycles,
  };
};

const writeManifest = async (
  outputRoot: string,
  distribution: StudioDistribution,
  selectedPluginIds: readonly string[]
): Promise<void> => {
  assertDirectory(outputRoot);
  const installed = resolveInstalledPluginSources(
    resolve(outputRoot, '..'),
    distribution,
    selectedPluginIds
  ).filter((source) => source.catalog.enabled);
  const generated = join(outputRoot, 'server', 'generated');
  mkdirSync(generated, { recursive: true });
  const manifest = {
    schemaVersion: 1,
    distribution,
    ...(distribution === 'custom'
      ? {
          pluginSetFingerprint: pluginSetFingerprint(selectedPluginIds),
          provisioningSnapshot: await createProvisioningSnapshot(selectedPluginIds),
        }
      : {}),
    includedPluginIds: [
      ...selectedPluginIds,
      ...installed.map((source) => source.catalog.pluginId),
    ],
    installedPlugins: installed.map(({ catalog }) => ({
      pluginId: catalog.pluginId,
      sourceRef: catalog.sourceRef,
    })),
    excludedWorkspacePackages,
  };
  writeFileSync(
    join(generated, 'studio-distribution.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
    'utf8'
  );
};

const pruneDeploy = (
  deployRoot: string,
  distribution: StudioDistribution,
  selectedPluginIds: readonly string[]
): void => {
  assertDirectory(deployRoot);
  for (const packageName of excludedWorkspacePackages) {
    removeDeployedPackage(deployRoot, `@sva/${packageName}`);
  }
  for (const entry of pluginCatalog.filter(isInstalledPluginCatalogEntry)) {
    const selected =
      entry.enabled &&
      (distribution === 'custom'
        ? selectedPluginIds.includes(entry.pluginId)
        : entry.distribution === distribution);
    if (!selected) removeDeployedPackage(deployRoot, entry.sourceRef);
  }
};

const targetPath = resolve(target ?? '');

if (command === 'selection') {
  process.stdout.write(
    `${JSON.stringify({ distribution, pluginIds, pluginSetFingerprint: pluginSetFingerprint(pluginIds) })}\n`
  );
} else if (command === 'installed-plugin-fingerprint') {
  assertDirectory(targetPath);
  process.stdout.write(
    `${fingerprintInstalledPluginSources(resolveInstalledPluginSources(targetPath, distribution, pluginIds))}\n`
  );
} else if (command === 'write-manifest') {
  void writeManifest(targetPath, distribution, pluginIds).catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
} else if (command === 'write-chunk-provenance') {
  assertDirectory(targetPath);
  writeChunkProvenance(targetPath, distribution, pluginIds, excludedWorkspacePackages);
} else if (command === 'prune-deploy') {
  pruneDeploy(targetPath, distribution, pluginIds);
} else {
  throw new Error(`invalid_studio_distribution_artifact_command:${command ?? ''}`);
}
