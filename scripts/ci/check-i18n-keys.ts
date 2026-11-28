import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  definePluginManifest,
  mergePluginTranslations,
  type PluginDescriptor,
  type PluginManifest,
} from '@sva/plugin-sdk';
import rawPluginCatalog from '../../apps/sva-studio-react/plugin-catalog.json';
import { DEFAULT_LOCALE, i18nResources } from '../../apps/sva-studio-react/src/i18n/resources.js';
import {
  createMergeTracker,
  mergePluginLocaleResources,
  type TranslationRecord,
} from '../../apps/sva-studio-react/src/i18n/resources-merge.js';
import {
  isWorkspacePluginCatalogEntry,
  parsePluginCatalogConfig,
  type WorkspacePluginCatalogConfigEntry,
} from '../../apps/sva-studio-react/src/lib/plugin-catalog-config.js';
import {
  extractPluginDefinition,
  getWorkspacePluginDescriptorCandidates,
} from '../../apps/sva-studio-react/src/lib/plugin-catalog-loader.js';

const PROJECT_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx']);
const I18N_USAGE_PATTERN = /\b(t|pt)\(\s*(['"`])([^'"`]+)\2(?=\s*[,)])/g;

const legacyNamespaces = new Map([
  ['app-translations', 'appTranslations.ui'],
  ['generic-items', 'genericItems'],
  ['waste-management', 'wasteManagement'],
]);

export const resolveTranslationSources = (catalog: unknown) => [
  { relativeRoot: 'apps/sva-studio-react/src', namespace: null, relativeT: false },
  ...parsePluginCatalogConfig(catalog)
    .filter(isWorkspacePluginCatalogEntry)
    .map((entry) => ({
      relativeRoot: `${entry.sourceRef}/src`,
      namespace: legacyNamespaces.get(entry.pluginId) ?? entry.pluginId,
      // Voucher form and editor helpers pass their plugin-scoped translator as t.
    relativeT: entry.pluginId === 'vouchers',
    })),
];

const loadWorkspaceDescriptor = async ({
  pluginId,
  sourceRef,
}: WorkspacePluginCatalogConfigEntry) => {
  const root = path.join(PROJECT_ROOT, sourceRef);
  const manifest = definePluginManifest(
    JSON.parse(await readFile(path.join(root, 'plugin.manifest.json'), 'utf8')) as PluginManifest
  );
  const entry = getWorkspacePluginDescriptorCandidates(manifest)
    .filter((candidate) => candidate.startsWith('src/'))
    .map((candidate) => path.join(root, candidate))
    .find(existsSync);
  if (manifest.pluginId !== pluginId || (manifest.entryPoints.descriptor && !entry)) {
    throw new Error(`plugin_i18n_descriptor_invalid:${pluginId}`);
  }
  if (!entry) return undefined;
  const descriptor = extractPluginDefinition(await import(pathToFileURL(entry).href));
  if (descriptor?.id !== pluginId) throw new Error(`plugin_i18n_descriptor_invalid:${pluginId}`);
  return descriptor;
};

export const loadWorkspaceDescriptors = async (catalog: unknown = rawPluginCatalog) =>
  Promise.all(
    parsePluginCatalogConfig(catalog)
      .filter(isWorkspacePluginCatalogEntry)
      .map(loadWorkspaceDescriptor)
  );

type TranslationNode = Readonly<Record<string, unknown>>;
type TranslationKeyExtractionOptions = Readonly<{
  namespace?: string | null;
  relativeT?: boolean;
}>;
type SourceFileContext = Readonly<{ filePath: string }> & TranslationKeyExtractionOptions;

const flattenTranslationKeys = (input: TranslationNode, prefix = ''): string[] => {
  const keys: string[] = [];

  for (const [key, value] of Object.entries(input)) {
    const nextPrefix = prefix ? `${prefix}.${key}` : key;

    if (typeof value === 'string') {
      keys.push(nextPrefix);
      continue;
    }

    if (value && typeof value === 'object') {
      keys.push(...flattenTranslationKeys(value as TranslationNode, nextPrefix));
    }
  }

  return keys;
};

const isTestSourceFile = (fileName: string): boolean => /\.(?:test|spec)\.[jt]sx?$/u.test(fileName);

const collectSourceFiles = async (
  directory: string,
  options: TranslationKeyExtractionOptions
): Promise<SourceFileContext[]> => {
  const entries = await readdir(directory, { withFileTypes: true });
  const files: SourceFileContext[] = [];

  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...(await collectSourceFiles(entryPath, options)));
      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    if (!SOURCE_EXTENSIONS.has(path.extname(entry.name))) {
      continue;
    }

    if (isTestSourceFile(entry.name)) {
      continue;
    }

    files.push({ filePath: entryPath, ...options });
  }

  return files;
};

const resolveSourceRoot = (relativeRoot: string): string => path.join(PROJECT_ROOT, relativeRoot);

export const collectTranslationKeysFromSource = (
  sourceCode: string,
  options: TranslationKeyExtractionOptions = {}
): Set<string> => {
  const keyMatches = new Set<string>();

  for (const match of sourceCode.matchAll(I18N_USAGE_PATTERN)) {
    const [, functionName, , literal] = match;
    const key = literal?.trim();
    if (!key || key.includes('${')) {
      continue;
    }

    if ((functionName === 'pt' || options.relativeT) && options.namespace) {
      keyMatches.add(`${options.namespace}.${key}`);
      continue;
    }

    keyMatches.add(key);
  }

  return keyMatches;
};

const collectUsedTranslationKeys = async (
  files: readonly SourceFileContext[]
): Promise<Map<string, Set<string>>> => {
  const usedByFile = new Map<string, Set<string>>();

  for (const { filePath, ...options } of files) {
    const sourceCode = await readFile(filePath, 'utf8');
    const keyMatches = collectTranslationKeysFromSource(sourceCode, options);

    if (keyMatches.size > 0) {
      usedByFile.set(filePath, keyMatches);
    }
  }

  return usedByFile;
};

const ensureLocaleParity = (): string[] => {
  const localeKeys = Object.fromEntries(
    Object.entries(i18nResources).map(([locale, translations]) => [
      locale,
      new Set(flattenTranslationKeys(translations)),
    ])
  ) as Record<string, Set<string>>;

  const referenceKeys = localeKeys[DEFAULT_LOCALE];
  if (!referenceKeys) {
    return [`Default locale '${DEFAULT_LOCALE}' existiert nicht in i18nResources.`];
  }

  const problems: string[] = [];

  for (const [locale, keys] of Object.entries(localeKeys)) {
    if (locale === DEFAULT_LOCALE) {
      continue;
    }

    const missingInLocale = [...referenceKeys].filter((key) => !keys.has(key));
    const extraInLocale = [...keys].filter((key) => !referenceKeys.has(key));

    if (missingInLocale.length > 0) {
      problems.push(
        `Locale '${locale}' fehlen ${missingInLocale.length} Keys: ${missingInLocale.join(', ')}`
      );
    }

    if (extraInLocale.length > 0) {
      problems.push(
        `Locale '${locale}' hat ${extraInLocale.length} unbekannte Keys: ${extraInLocale.join(', ')}`
      );
    }
  }

  return problems;
};

export const collectAvailableKeys = (
  descriptors: readonly (
    Pick<PluginDescriptor, 'id' | 'displayName' | 'translations'> | undefined
  )[]
): Set<string> => {
  const definitions = descriptors.flatMap((descriptor) =>
    descriptor ? [{ ...descriptor, routes: [] }] : []
  );
  const pluginResources = mergePluginTranslations(definitions);
  const tracker = createMergeTracker(['de', 'en'] as const);
  const mergeLocale = (locale: keyof typeof i18nResources) =>
    mergePluginLocaleResources({
      locale,
      source: (pluginResources[locale] ?? {}) as TranslationRecord,
      target: i18nResources[locale],
      tracker,
    }).mergedLocaleResource;
  const availableKeys = new Set(flattenTranslationKeys(mergeLocale(DEFAULT_LOCALE)));
  mergeLocale('en');
  return availableKeys;
};

const run = async (): Promise<void> => {
  const parityProblems = ensureLocaleParity();

  const fileGroups = await Promise.all(
    resolveTranslationSources(rawPluginCatalog).map(({ relativeRoot, ...options }) =>
      collectSourceFiles(resolveSourceRoot(relativeRoot), options)
    )
  );
  const files = fileGroups.flat();
  const usedByFile = await collectUsedTranslationKeys(files);

  const availableKeys = collectAvailableKeys(await loadWorkspaceDescriptors());
  const missingUsageKeys: string[] = [];

  for (const [filePath, keys] of usedByFile.entries()) {
    for (const key of keys) {
      if (!availableKeys.has(key)) {
        missingUsageKeys.push(`${path.relative(PROJECT_ROOT, filePath)} -> ${key}`);
      }
    }
  }

  if (parityProblems.length > 0 || missingUsageKeys.length > 0) {
    console.error('i18n-Key-Check fehlgeschlagen.');

    if (parityProblems.length > 0) {
      console.error('\nLocale-Paritaet:');
      for (const problem of parityProblems) {
        console.error(`- ${problem}`);
      }
    }

    if (missingUsageKeys.length > 0) {
      console.error('\nFehlende Keys aus t(...) Aufrufen:');
      for (const entry of missingUsageKeys) {
        console.error(`- ${entry}`);
      }
    }

    process.exit(1);
  }

  const usedKeyCount = [...usedByFile.values()].reduce((acc, current) => acc + current.size, 0);
  console.info(
    `i18n-Key-Check erfolgreich (${usedKeyCount} verwendete Keys, ${availableKeys.size} definierte Keys).`
  );
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void run().catch((error: unknown) => {
    console.error('i18n-Key-Check fehlgeschlagen (unerwarteter Fehler).');
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
