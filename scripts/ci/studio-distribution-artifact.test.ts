import { execFileSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

const workspaceRoot = process.cwd();
const scriptPath = path.join(workspaceRoot, 'scripts/ci/studio-distribution-artifact.ts');
const temporaryDirectories: string[] = [];
const writeEmptyInstalledCatalog = (appRoot: string): void => {
  writeFileSync(path.join(appRoot, 'package.json'), JSON.stringify({ dependencies: {} }));
  writeFileSync(path.join(appRoot, 'plugin-catalog.json'), '[]');
};

const runArtifactCommand = (
  command:
    | 'selection'
    | 'installed-plugin-fingerprint'
    | 'write-manifest'
    | 'write-chunk-provenance'
    | 'prune-deploy',
  target: string,
  distribution: string,
  pluginIds?: string
) => {
  const args = ['--import', 'tsx', scriptPath, command];
  if (command !== 'selection') args.push(target, distribution);
  else args.push('ignored', distribution);
  return execFileSync(process.execPath, args, {
    cwd: workspaceRoot,
    env: { ...process.env, ...(pluginIds ? { SVA_STUDIO_PLUGIN_IDS: pluginIds } : {}) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
};

describe('studio-distribution-artifact', () => {
  afterEach(() => {
    for (const directoryPath of temporaryDirectories.splice(0)) {
      rmSync(directoryPath, { recursive: true, force: true });
    }
  });

  const createChunkFixture = (distribution: 'studio' | 'ssf') => {
    const appRoot = mkdtempSync(path.join(os.tmpdir(), 'studio-chunk-provenance-'));
    temporaryDirectories.push(appRoot);
    writeEmptyInstalledCatalog(appRoot);
    const outputRoot = path.join(appRoot, '.output');
    const reportRoot = path.join(appRoot, '.generated', 'chunk-provenance');
    mkdirSync(path.join(outputRoot, 'public', 'assets'), { recursive: true });
    mkdirSync(path.join(outputRoot, 'server', '_ssr'), { recursive: true });
    mkdirSync(path.join(outputRoot, 'server', 'node_modules', 'tslib', 'modules'), {
      recursive: true,
    });
    mkdirSync(reportRoot, { recursive: true });
    for (const file of [
      'public/assets/index.js',
      'server/_ssr/router.mjs',
      'server/node_modules/tslib/tslib.js',
      'server/node_modules/tslib/tslib.es6.js',
      'server/node_modules/tslib/tslib.es6.mjs',
      'server/node_modules/tslib/modules/index.js',
    ])
      writeFileSync(path.join(outputRoot, file), `// ${file}`);
    const plugin = distribution === 'ssf' ? 'plugin-ssf' : 'plugin-news';
    writeFileSync(
      path.join(reportRoot, 'client.json'),
      JSON.stringify([
        { fileName: 'assets/index.js', modules: [`/workspace/packages/${plugin}/src/client.ts`] },
      ])
    );
    writeFileSync(
      path.join(reportRoot, 'ssr.json'),
      JSON.stringify([
        { fileName: 'assets/router.js', modules: [`/workspace/packages/${plugin}/src/server.ts`] },
      ])
    );
    writeFileSync(
      path.join(reportRoot, 'nitro.json'),
      JSON.stringify([
        {
          fileName: '_ssr/router.mjs',
          modules: ['/workspace/app/node_modules/.nitro/vite/services/ssr/assets/router.js'],
        },
      ])
    );
    return { outputRoot, reportRoot };
  };

  it.each(['studio', 'ssf'] as const)(
    'attests all final %s chunks and maps SSR sources through Nitro',
    (distribution) => {
      const { outputRoot } = createChunkFixture(distribution);
      runArtifactCommand('write-chunk-provenance', outputRoot, distribution);
      const manifest = JSON.parse(
        readFileSync(
          path.join(outputRoot, 'server', 'generated', 'studio-chunk-provenance.json'),
          'utf8'
        )
      );
      expect(manifest).toMatchObject({ schemaVersion: 1, distribution });
      expect(manifest.chunks).toHaveLength(6);
      expect(
        manifest.chunks.find((chunk: { path: string }) => chunk.path === 'server/_ssr/router.mjs')
          .pluginPackages
      ).toEqual([distribution === 'ssf' ? 'plugin-ssf' : 'plugin-news']);
    }
  );

  it.each([
    '.env',
    'assets/.ENV.local',
    'assets/.git/config',
    'assets/database.sql.gz',
    'assets/editor.log',
    'assets/config.json.bak',
  ])('rejects a sensitive entry in the public build (%s)', (publicPath) => {
    const { outputRoot } = createChunkFixture('studio');
    const file = path.join(outputRoot, 'public', publicPath);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, 'fixture');

    expect(() => runArtifactCommand('write-chunk-provenance', outputRoot, 'studio')).toThrow(
      'sensitive_studio_public_asset:'
    );
  });

  it('preserves ordinary public files and well-known paths', () => {
    const { outputRoot } = createChunkFixture('studio');
    const wellKnown = path.join(outputRoot, 'public', '.well-known');
    mkdirSync(wellKnown);
    writeFileSync(path.join(wellKnown, 'security.txt'), 'fixture');
    writeFileSync(path.join(outputRoot, 'public', 'assets', 'document.pdf'), 'fixture');

    expect(() => runArtifactCommand('write-chunk-provenance', outputRoot, 'studio')).not.toThrow();
  });

  it('includes app texts and vouchers in Studio and supports explicit custom voucher selection', () => {
    const studio = JSON.parse(runArtifactCommand('selection', '', 'studio').toString('utf8'));
    expect(studio.pluginIds).toContain('vouchers');
    expect(studio.pluginIds).toContain('construction-sites');
    expect(studio.pluginIds).toContain('jobs');
    expect(studio.pluginIds).toContain('search');
    expect(studio.pluginIds).toContain('app-translations');
    const ssf = JSON.parse(runArtifactCommand('selection', '', 'ssf').toString('utf8'));
    expect(ssf.pluginIds).not.toContain('app-translations');
    expect(ssf.pluginIds).not.toContain('search');
    const appPackage = JSON.parse(
      readFileSync(path.join(workspaceRoot, 'apps/sva-studio-react/package.json'), 'utf8')
    );
    expect(appPackage.dependencies['@sva/plugin-vouchers']).toBe('workspace:*');

    const custom = JSON.parse(
      runArtifactCommand('selection', '', 'custom', 'poi,vouchers').toString('utf8')
    );
    expect(custom.pluginIds).toEqual(['poi', 'vouchers']);
  });
  it('canonicalizes and fingerprints a custom plugin selection', () => {
    const output = runArtifactCommand('selection', '', 'custom', 'ssf,news,categories');
    const selection = JSON.parse(output.toString('utf8'));
    expect(selection).toMatchObject({
      distribution: 'custom',
      pluginIds: ['categories', 'news', 'ssf'],
    });
    expect(selection.pluginSetFingerprint).toMatch(/^[a-f0-9]{64}$/u);
  });

  it.each(['', 'news,news', 'unknown', 'news,', 'media', 'assistant', 'notifications'])(
    'rejects an invalid custom selection %j before writing an artifact',
    (pluginIds) => {
      expect(() => runArtifactCommand('selection', '', 'custom', pluginIds)).toThrow();
    }
  );

  it('attests every selected custom plugin and rejects an excluded executable source', () => {
    const { outputRoot, reportRoot } = createChunkFixture('ssf');
    const selected = ['categories', 'news', 'ssf'];
    const modules = selected.map((id) => `/workspace/packages/plugin-${id}/src/index.ts`);
    writeFileSync(
      path.join(reportRoot, 'client.json'),
      JSON.stringify([{ fileName: 'assets/index.js', modules }])
    );
    writeFileSync(
      path.join(reportRoot, 'ssr.json'),
      JSON.stringify([{ fileName: 'assets/router.js', modules }])
    );
    runArtifactCommand('write-manifest', outputRoot, 'custom', 'ssf,news,categories');
    runArtifactCommand('write-chunk-provenance', outputRoot, 'custom', 'ssf,news,categories');
    const manifest = JSON.parse(
      readFileSync(path.join(outputRoot, 'server/generated/studio-distribution.json'), 'utf8')
    );
    const provenance = JSON.parse(
      readFileSync(path.join(outputRoot, 'server/generated/studio-chunk-provenance.json'), 'utf8')
    );
    expect(manifest.includedPluginIds).toEqual(selected);
    expect(
      manifest.provisioningSnapshot.activationPolicies.modules.map(
        ({ moduleId }: { moduleId: string }) => moduleId
      )
    ).toEqual(selected);
    expect(
      manifest.provisioningSnapshot.moduleIamContracts.map(
        ({ moduleId }: { moduleId: string }) => moduleId
      )
    ).toEqual(expect.arrayContaining([...selected, 'media']));
    expect(manifest.provisioningSnapshot.tenantLifecycles).toEqual([
      expect.objectContaining({ pluginId: 'ssf' }),
    ]);
    expect(provenance.pluginSetFingerprint).toBe(manifest.pluginSetFingerprint);
    expect(manifest.excludedWorkspacePackages).toContain('plugin-events');
    writeFileSync(
      path.join(reportRoot, 'client.json'),
      JSON.stringify([
        {
          fileName: 'assets/index.js',
          modules: [...modules, '/workspace/packages/plugin-events/src/index.ts'],
        },
      ])
    );
    expect(() =>
      runArtifactCommand('write-chunk-provenance', outputRoot, 'custom', 'ssf,news,categories')
    ).toThrow();
  });

  it('rejects an excluded source module and an unknown final JavaScript file', () => {
    const { outputRoot, reportRoot } = createChunkFixture('ssf');
    writeFileSync(
      path.join(reportRoot, 'client.json'),
      JSON.stringify([
        { fileName: 'assets/index.js', modules: ['/workspace/packages/plugin-news/src/page.ts'] },
      ])
    );
    expect(() => runArtifactCommand('write-chunk-provenance', outputRoot, 'ssf')).toThrow();
    writeFileSync(
      path.join(reportRoot, 'client.json'),
      JSON.stringify([
        { fileName: 'assets/index.js', modules: ['/workspace/packages/plugin-ssf/src/page.ts'] },
      ])
    );
    writeFileSync(path.join(outputRoot, 'server', 'unknown.mjs'), '// unknown');
    expect(() => runArtifactCommand('write-chunk-provenance', outputRoot, 'ssf')).toThrow();
  });

  it.each(['waste-management-contracts', 'waste-management-runtime'] as const)(
    'rejects %s from workspace, node_modules and pnpm chunks in SSF',
    (packageName) => {
      const { outputRoot, reportRoot } = createChunkFixture('ssf');
      const sources = [
        `/workspace/packages/${packageName}/src/index.ts`,
        `/workspace/node_modules/@sva/${packageName}/dist/index.js`,
        `/workspace/node_modules/.pnpm/@sva+${packageName}@1.0.0/node_modules/@sva/${packageName}/dist/index.js`,
      ];
      for (const source of sources) {
        const serverChunk = source.includes('/.pnpm/');
        writeFileSync(
          path.join(reportRoot, serverChunk ? 'ssr.json' : 'client.json'),
          JSON.stringify([
            { fileName: serverChunk ? 'assets/router.js' : 'assets/index.js', modules: [source] },
          ])
        );
        expect(() => runArtifactCommand('write-chunk-provenance', outputRoot, 'ssf')).toThrow(
          `chunk_provenance_excluded_plugin:${packageName}`
        );
      }
    }
  );

  it('records bundled Waste packages as allowed Studio chunk sources', () => {
    const { outputRoot, reportRoot } = createChunkFixture('studio');
    writeFileSync(
      path.join(reportRoot, 'client.json'),
      JSON.stringify([
        {
          fileName: 'assets/index.js',
          modules: [
            '/workspace/packages/plugin-news/src/client.ts',
            '/workspace/packages/waste-management-contracts/src/index.ts',
            '/workspace/packages/waste-management-runtime/src/index.ts',
          ],
        },
      ])
    );
    runArtifactCommand('write-chunk-provenance', outputRoot, 'studio');
    const provenance = JSON.parse(
      readFileSync(
        path.join(outputRoot, 'server', 'generated', 'studio-chunk-provenance.json'),
        'utf8'
      )
    );
    expect(
      provenance.chunks.find((chunk: { path: string }) => chunk.path === 'public/assets/index.js')
        .pluginPackages
    ).toEqual(['plugin-news', 'waste-management-contracts', 'waste-management-runtime']);
  });

  it('rejects source maps from the final output', () => {
    const { outputRoot } = createChunkFixture('ssf');
    writeFileSync(path.join(outputRoot, 'public', 'assets', 'index.js.map'), '{}');
    expect(() => runArtifactCommand('write-chunk-provenance', outputRoot, 'ssf')).toThrow();
  });

  it('attests a selected installed package from the same catalog used by the build', () => {
    const { outputRoot, reportRoot } = createChunkFixture('studio');
    const appRoot = path.dirname(outputRoot);
    const packageRoot = path.join(appRoot, 'node_modules', '@vendor', 'calendar');
    mkdirSync(path.join(packageRoot, 'dist'), { recursive: true });
    writeFileSync(
      path.join(appRoot, 'package.json'),
      JSON.stringify({ dependencies: { '@vendor/calendar': '1.0.0' } })
    );
    writeFileSync(
      path.join(appRoot, 'plugin-catalog.json'),
      JSON.stringify([
        {
          pluginId: 'calendar',
          sourceType: 'installed-distribution',
          enabled: true,
          sourceRef: '@vendor/calendar',
          distribution: 'studio',
        },
      ])
    );
    writeFileSync(
      path.join(packageRoot, 'package.json'),
      JSON.stringify({
        name: '@vendor/calendar',
        version: '1.0.0',
        exports: { './plugin.manifest.json': './plugin.manifest.json' },
      })
    );
    writeFileSync(
      path.join(packageRoot, 'plugin.manifest.json'),
      JSON.stringify({
        pluginId: 'calendar',
        manifestVersion: 1,
        extensionTier: 'feature',
        status: 'active',
        tenantActivationPolicy: 'optional',
        version: '1.0.0',
        sdkVersion: '0.0.1',
        hostCompatibility: { studioVersionRange: '^0.0.1' },
        entryPoints: { browser: './dist/browser.js', descriptor: './dist/descriptor.js' },
      })
    );
    for (const file of ['browser.js', 'descriptor.js'])
      writeFileSync(path.join(packageRoot, 'dist', file), 'export {};');
    writeFileSync(
      path.join(reportRoot, 'client.json'),
      JSON.stringify([
        {
          fileName: 'assets/index.js',
          modules: [
            '/workspace/packages/plugin-news/src/client.ts',
            path.join(packageRoot, 'dist', 'browser.js'),
          ],
        },
      ])
    );
    writeFileSync(
      path.join(reportRoot, 'ssr.json'),
      JSON.stringify([
        {
          fileName: 'assets/router.js',
          modules: [
            '/workspace/packages/plugin-news/src/server.ts',
            path.join(packageRoot, 'dist', 'descriptor.js'),
          ],
        },
      ])
    );
    runArtifactCommand('write-manifest', outputRoot, 'studio');
    runArtifactCommand('write-chunk-provenance', outputRoot, 'studio');
    const manifest = JSON.parse(
      readFileSync(path.join(outputRoot, 'server', 'generated', 'studio-distribution.json'), 'utf8')
    );
    const provenance = JSON.parse(
      readFileSync(
        path.join(outputRoot, 'server', 'generated', 'studio-chunk-provenance.json'),
        'utf8'
      )
    );
    expect(manifest.installedPlugins).toEqual([
      { pluginId: 'calendar', sourceRef: '@vendor/calendar' },
    ]);
    expect(manifest.includedPluginIds).toContain('calendar');
    expect(
      provenance.chunks.find((chunk: { path: string }) => chunk.path === 'public/assets/index.js')
        .pluginPackages
    ).toEqual(['@vendor/calendar', 'plugin-news']);
    expect(
      provenance.chunks.find((chunk: { path: string }) => chunk.path === 'server/_ssr/router.mjs')
        .pluginPackages
    ).toEqual(['@vendor/calendar', 'plugin-news']);

    const fingerprint = (distribution: 'studio' | 'ssf') =>
      runArtifactCommand('installed-plugin-fingerprint', appRoot, distribution)
        .toString('utf8')
        .trim();
    const before = { studio: fingerprint('studio'), ssf: fingerprint('ssf') };
    expect(before.studio).toMatch(/^[a-f0-9]{64}$/u);
    writeFileSync(path.join(packageRoot, 'dist', 'browser.js'), 'export const changed = true;');
    expect(fingerprint('studio')).not.toBe(before.studio);
    expect(fingerprint('ssf')).toBe(before.ssf);
  });

  it('writes the attested manifest and removes SSF from a studio deploy tree', () => {
    const temporaryDirectory = mkdtempSync(path.join(os.tmpdir(), 'studio-distribution-artifact-'));
    temporaryDirectories.push(temporaryDirectory);

    const deployRoot = path.join(temporaryDirectory, 'deploy');
    const outputRoot = path.join(temporaryDirectory, 'output');
    writeEmptyInstalledCatalog(temporaryDirectory);
    for (const packageRoot of [
      path.join(deployRoot, 'node_modules', '@sva', 'plugin-ssf'),
      path.join(deployRoot, 'node_modules', '@sva', 'plugin-news'),
      path.join(
        deployRoot,
        'node_modules',
        '.pnpm',
        '@sva+plugin-ssf@1.0.0',
        'node_modules',
        '@sva',
        'plugin-ssf'
      ),
      path.join(
        deployRoot,
        'node_modules',
        '.pnpm',
        '@sva+plugin-news@1.0.0',
        'node_modules',
        '@sva',
        'plugin-news'
      ),
    ]) {
      mkdirSync(packageRoot, { recursive: true });
    }
    mkdirSync(outputRoot, { recursive: true });

    runArtifactCommand('prune-deploy', deployRoot, 'studio');
    runArtifactCommand('write-manifest', outputRoot, 'studio');

    expect(existsSync(path.join(deployRoot, 'node_modules', '@sva', 'plugin-ssf'))).toBe(false);
    expect(
      existsSync(
        path.join(
          deployRoot,
          'node_modules',
          '.pnpm',
          '@sva+plugin-ssf@1.0.0',
          'node_modules',
          '@sva',
          'plugin-ssf'
        )
      )
    ).toBe(false);
    expect(existsSync(path.join(deployRoot, 'node_modules', '@sva', 'plugin-news'))).toBe(true);
    expect(
      JSON.parse(
        readFileSync(
          path.join(outputRoot, 'server', 'generated', 'studio-distribution.json'),
          'utf8'
        )
      )
    ).toEqual({
      schemaVersion: 1,
      distribution: 'studio',
      includedPluginIds: [
        'app-general',
        'app-translations',
        'categories',
        'cockpit',
        'cockpit-cards',
        'construction-sites',
        'events',
        'faq',
        'generic-items',
        'ivcampus',
        'jobs',
        'measurement-stations',
        'news',
        'poi',
        'projects',
        'search',
        'static-pages',
        'surveys',
        'tours',
        'vouchers',
        'waste-management',
        'weather',
      ],
      installedPlugins: [],
      excludedWorkspacePackages: ['plugin-ssf'],
    });
  });

  it.each(['studio', 'ssf', 'custom'] as const)(
    'prunes installed Studio-only packages from %s according to the catalog selection',
    (distribution) => {
      const deployRoot = mkdtempSync(path.join(os.tmpdir(), 'studio-installed-pruning-'));
      temporaryDirectories.push(deployRoot);
      const nodeModules = path.join(deployRoot, 'node_modules');
      const packageRoot = path.join(
        nodeModules, '.pnpm', 'a-installed-tarball', 'node_modules', '@sva', 'plugin-application-workspace'
      );
      const directLink = path.join(nodeModules, '@sva', 'plugin-application-workspace');
      const transitiveLink = path.join(
        nodeModules, '.pnpm', 'z-consumer', 'node_modules', '@sva', 'plugin-application-workspace'
      );
      const sharedPackage = path.join(nodeModules, '@sva', 'plugin-sdk');
      mkdirSync(packageRoot, { recursive: true });
      mkdirSync(sharedPackage, { recursive: true });
      mkdirSync(path.dirname(transitiveLink), { recursive: true });
      writeFileSync(
        path.join(packageRoot, 'package.json'),
        JSON.stringify({ name: '@sva/plugin-application-workspace' })
      );
      symlinkSync(packageRoot, directLink, 'dir');
      symlinkSync(packageRoot, transitiveLink, 'dir');

      runArtifactCommand(
        'prune-deploy', deployRoot, distribution, distribution === 'custom' ? 'ssf' : undefined
      );

      const retained = distribution === 'studio';
      for (const location of [directLink, packageRoot, transitiveLink]) {
        expect(lstatSync(location, { throwIfNoEntry: false }) !== undefined).toBe(retained);
      }
      expect(existsSync(sharedPackage)).toBe(true);
    }
  );

  it('writes the SSF exclusion contract and removes regular plugin packages', () => {
    const temporaryDirectory = mkdtempSync(path.join(os.tmpdir(), 'studio-distribution-artifact-'));
    temporaryDirectories.push(temporaryDirectory);
    const deployRoot = path.join(temporaryDirectory, 'deploy');
    const outputRoot = path.join(temporaryDirectory, 'output');
    writeEmptyInstalledCatalog(temporaryDirectory);
    for (const packageName of [
      'plugin-ssf',
      'plugin-news',
      'plugin-ivcampus',
      'plugin-waste-management',
      'waste-management-contracts',
      'waste-management-runtime',
    ]) {
      mkdirSync(path.join(deployRoot, 'node_modules', '@sva', packageName), { recursive: true });
      mkdirSync(
        path.join(
          deployRoot,
          'node_modules',
          '.pnpm',
          `${packageName}@1.0.0`,
          'node_modules',
          '@sva',
          packageName
        ),
        { recursive: true }
      );
    }
    mkdirSync(outputRoot, { recursive: true });

    runArtifactCommand('prune-deploy', deployRoot, 'ssf');
    runArtifactCommand('write-manifest', outputRoot, 'ssf');

    expect(existsSync(path.join(deployRoot, 'node_modules', '@sva', 'plugin-ssf'))).toBe(true);
    for (const packageName of [
      'plugin-news',
      'plugin-ivcampus',
      'plugin-waste-management',
      'waste-management-contracts',
      'waste-management-runtime',
    ]) {
      expect(existsSync(path.join(deployRoot, 'node_modules', '@sva', packageName))).toBe(false);
      expect(
        existsSync(
          path.join(
            deployRoot,
            'node_modules',
            '.pnpm',
            `${packageName}@1.0.0`,
            'node_modules',
            '@sva',
            packageName
          )
        )
      ).toBe(false);
    }
    expect(
      JSON.parse(
        readFileSync(
          path.join(outputRoot, 'server', 'generated', 'studio-distribution.json'),
          'utf8'
        )
      )
    ).toEqual({
      schemaVersion: 1,
      distribution: 'ssf',
      includedPluginIds: ['ssf'],
      installedPlugins: [],
      excludedWorkspacePackages: [
        'plugin-app-general',
        'plugin-app-translations',
        'plugin-categories',
        'plugin-cockpit',
        'plugin-cockpit-cards',
        'plugin-construction-sites',
        'plugin-events',
        'plugin-faq',
        'plugin-generic-items',
        'plugin-ivcampus',
        'plugin-jobs',
        'plugin-measurement-stations',
        'plugin-news',
        'plugin-poi',
        'plugin-projects',
        'plugin-search',
        'plugin-static-pages',
        'plugin-surveys',
        'plugin-tours',
        'plugin-vouchers',
        'plugin-waste-management',
        'plugin-weather',
        'waste-management-contracts',
        'waste-management-runtime',
      ],
    });
  });
});
